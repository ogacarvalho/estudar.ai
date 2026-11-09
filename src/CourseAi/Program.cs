using Anthropic;
using CourseAi.Features.Contas;
using CourseAi.Features.Cursos;
using CourseAi.Fila;
using CourseAi.Fila.Handlers;
using CourseAi.Geracao.Generos;
using CourseAi.Geracao.Ia;
using CourseAi.Geracao.Orcamento;
using CourseAi.Geracao.Triagem;
using CourseAi.Geracao.Audio;
using CourseAi.Infra.Armazenamento;
using CourseAi.Infra.Banco;
using CourseAi.Infra.Imagem;
using CourseAi.Infra.Pdf;
using CourseAi.Infra.Tts;
using Dapper;
using FluentValidation;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);

// ── Banco ─────────────────────────────────────────────────────────
DefaultTypeMap.MatchNamesWithUnderscores = true;   // coluna_snake_case ↔ PropriedadePascalCase
builder.Services.AddSingleton(_ =>
{
    var conexao = builder.Configuration.GetConnectionString("Banco")
        ?? throw new InvalidOperationException("ConnectionStrings:Banco não configurada.");
    return new NpgsqlDataSourceBuilder(conexao).Build();
});
builder.Services.AddSingleton<ExecutorMigracoes>();
builder.Services.AddSingleton<SeedGeneros>();

// ── Contas e autenticação (Identity + cookie) ─────────────────────
builder.Services
    .AddIdentityCore<Usuario>(opcoes =>
    {
        opcoes.User.RequireUniqueEmail = true;
        opcoes.Password.RequiredLength = 8;
        opcoes.Password.RequireDigit = false;
        opcoes.Password.RequireLowercase = false;
        opcoes.Password.RequireUppercase = false;
        opcoes.Password.RequireNonAlphanumeric = false;
        opcoes.Lockout.MaxFailedAccessAttempts = 5;
        opcoes.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
    })
    .AddUserStore<UsuarioStore>()
    .AddClaimsPrincipalFactory<FabricaClaimsUsuario>()
    .AddErrorDescriber<DescritorErrosIdentity>()
    .AddSignInManager();

builder.Services
    .AddAuthentication(IdentityConstants.ApplicationScheme)
    .AddIdentityCookies(cookies => cookies.ApplicationCookie!.Configure(opcoes =>
    {
        opcoes.Cookie.Name = "courseai.sessao";
        opcoes.Cookie.HttpOnly = true;
        opcoes.Cookie.SameSite = SameSiteMode.Lax;
        opcoes.ExpireTimeSpan = TimeSpan.FromDays(30);
        opcoes.SlidingExpiration = true;
        // API: responde 401/403 em vez de redirecionar para uma página de login.
        opcoes.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; };
        opcoes.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; };
    }));

builder.Services.AddAuthorizationBuilder()
    .AddPolicy(Politicas.PodeGerar, p => p.RequireAssertion(ctx =>
        ctx.User.HasClaim(ClaimsCourseAi.Plano, Planos.Assinante) || ctx.User.HasClaim(ClaimsCourseAi.Papel, Papeis.Admin)))
    .AddPolicy(Politicas.Admin, p => p.RequireClaim(ClaimsCourseAi.Papel, Papeis.Admin));

// ── Geração (IA) ──────────────────────────────────────────────────
builder.Services.Configure<OpcoesIa>(builder.Configuration.GetSection(OpcoesIa.Secao));
// Toda chamada passa pelo ClienteIaRegistrado, que grava pedido e resposta em chamada_ia (ferramenta Inspecionar).
builder.Services.AddSingleton<IClienteIa>(sp => new ClienteIaRegistrado(
    CriarClienteIa(sp), sp.GetRequiredService<NpgsqlDataSource>(), sp.GetRequiredService<ServicoOrcamento>(),
    sp.GetRequiredService<ILogger<ClienteIaRegistrado>>()));

IClienteIa CriarClienteIa(IServiceProvider sp)
{
    var opcoes = sp.GetRequiredService<IOptions<OpcoesIa>>().Value;
    var logger = sp.GetRequiredService<ILogger<Program>>();
    var chave = opcoes.ChaveApi ?? builder.Configuration["ANTHROPIC_API_KEY"];
    var usarClaude = opcoes.Provedor switch
    {
        "claude" => true,
        "simulado" => false,
        _ => !string.IsNullOrWhiteSpace(chave),
    };

    if (!usarClaude)
    {
        logger.LogWarning("IA em modo SIMULADO: nenhuma chamada à API será feita e o conteúdo será de exemplo.");
        return new ClienteIaSimulado();
    }
    if (string.IsNullOrWhiteSpace(chave))
        throw new InvalidOperationException("Ia:Provedor = claude, mas nenhuma chave foi configurada (Ia:ChaveApi ou ANTHROPIC_API_KEY).");

    logger.LogInformation("IA: Claude (triagem {Triagem}, roteiro {Roteiro}, aula {Aula})",
        opcoes.Modelos.Triagem, opcoes.Modelos.Roteiro, opcoes.Modelos.Aula);
    return new ClienteClaude(new AnthropicClient { ApiKey = chave });
}

builder.Services.AddSingleton<RepositorioGeneros>();
builder.Services.AddSingleton<ServicoOrcamento>();
builder.Services.AddSingleton<ServicoTriagem>();
builder.Services.AddSingleton<CourseAi.Geracao.Experimentos.ServicoExperimentos>();
builder.Services.AddSingleton<RepositorioCursos>();
builder.Services.AddSingleton<CourseAi.Features.Caderno.RepositorioCaderno>();
builder.Services.AddSingleton<CourseAi.Geracao.Professor.ServicoProfessor>();
builder.Services.AddSingleton<CourseAi.Features.Admin.RegistroAcessoAdmin>();

// ── Arquivos, áudio, imagens e PDF ────────────────────────────────
builder.Services.Configure<OpcoesArmazenamento>(builder.Configuration.GetSection(OpcoesArmazenamento.Secao));
builder.Services.AddSingleton<IArmazenamento, ArmazenamentoLocal>();
builder.Services.AddSingleton<RepositorioArquivos>();

builder.Services.Configure<OpcoesTts>(builder.Configuration.GetSection(OpcoesTts.Secao));
builder.Services.AddHttpClient<ClienteKokoro>(http => http.Timeout = TimeSpan.FromMinutes(5));
builder.Services.AddSingleton<Ffmpeg>();
builder.Services.AddSingleton<ServicoAudio>();

builder.Services.Configure<OpcoesImagem>(builder.Configuration.GetSection(OpcoesImagem.Secao));
builder.Services.AddHttpClient(nameof(GeradorImagemOpenAi), http => http.Timeout = TimeSpan.FromMinutes(3));
builder.Services.AddSingleton<IGeradorImagem>(sp =>
{
    var opcoes = sp.GetRequiredService<IOptions<OpcoesImagem>>().Value;
    var logger = sp.GetRequiredService<ILogger<Program>>();
    var chave = opcoes.ChaveApi ?? builder.Configuration["OPENAI_API_KEY"];
    var usarOpenAi = opcoes.Provedor switch
    {
        "openai" => true,
        "simulado" => false,
        _ => !string.IsNullOrWhiteSpace(chave),
    };

    if (!usarOpenAi)
    {
        logger.LogWarning("Imagens em modo SIMULADO: sem chave da OpenAI, as imagens serão ilustrações de exemplo.");
        return new GeradorImagemSimulado();
    }
    if (string.IsNullOrWhiteSpace(chave))
        throw new InvalidOperationException("Imagem:Provedor = openai, mas nenhuma chave foi configurada (Imagem:ChaveApi ou OPENAI_API_KEY).");

    logger.LogInformation("Imagens: OpenAI ({Modelo}, qualidade {Qualidade})", opcoes.Modelo, opcoes.Qualidade);
    var http = sp.GetRequiredService<IHttpClientFactory>().CreateClient(nameof(GeradorImagemOpenAi));
    return new GeradorImagemOpenAi(http, opcoes, chave);
});

builder.Services.Configure<OpcoesAplicacao>(builder.Configuration.GetSection(OpcoesAplicacao.Secao));
builder.Services.Configure<OpcoesPdf>(builder.Configuration.GetSection(OpcoesPdf.Secao));
builder.Services.AddSingleton<DesenhistaMermaid>();
builder.Services.AddSingleton<GeradorPdfCurso>();
builder.Services.AddSingleton<GeradorPdfCertificado>();

// ── Fila ──────────────────────────────────────────────────────────
builder.Services.Configure<OpcoesFila>(builder.Configuration.GetSection(OpcoesFila.Secao));
builder.Services.AddSingleton<IHandlerJob, GerarRoteiroHandler>();
builder.Services.AddSingleton<IHandlerJob, GerarAulaHandler>();
builder.Services.AddSingleton<IHandlerJob, CompletarCursoHandler>();
builder.Services.AddSingleton<IHandlerJob, GerarImagemHandler>();
builder.Services.AddSingleton<IHandlerJob, GerarAudioAulaHandler>();
builder.Services.AddSingleton<IHandlerJob, GerarPdfHandler>();
builder.Services.AddSingleton<IHandlerJob, GerarAudiolivroHandler>();
builder.Services.AddSingleton<IHandlerJob, GerarCertificadoHandler>();
builder.Services.AddHostedService<WorkerFila>();

// ── API ───────────────────────────────────────────────────────────
builder.Services.AddValidatorsFromAssemblyContaining<Program>();
builder.Services.AddControllers();
builder.Services.AddProblemDetails();

var app = builder.Build();

// ── Inicialização: migrações + gêneros ───────────────────────────
var pastaBase = AppContext.BaseDirectory;
await app.Services.GetRequiredService<ExecutorMigracoes>().Executar(Path.Combine(pastaBase, "db", "migracoes"));
await app.Services.GetRequiredService<SeedGeneros>().Executar(Path.Combine(pastaBase, "generos"));

// Modo linha de comando dos experimentos de qualidade: só enfileira; a API em execução processa a fila.
if (args.FirstOrDefault() == "experimento")
{
    await app.Services.GetRequiredService<CourseAi.Geracao.Experimentos.ServicoExperimentos>().ExecutarCli(args[1..]);
    return;
}

// Gera o PDF de um curso direto num arquivo, sem fila nem API (para ajustar o visual): pdf <cursoId> <saida.pdf>
if (args.FirstOrDefault() == "pdf" && args.Length == 3)
{
    var bytes = await app.Services.GetRequiredService<GeradorPdfCurso>().Gerar(Guid.Parse(args[1]), CancellationToken.None);
    await File.WriteAllBytesAsync(args[2], bytes);
    Console.WriteLine($"PDF gerado: {args[2]} ({bytes.Length / 1024} KB)");
    return;
}

app.UseExceptionHandler();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers().RequireAuthorization();   // tudo exige login, salvo [AllowAnonymous]

app.Run();

public partial class Program;
