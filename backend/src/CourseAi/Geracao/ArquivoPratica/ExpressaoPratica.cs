using System.Globalization;

namespace CourseAi.Geracao.ArquivoPratica;

/// <summary>
/// Avaliador mínimo das colunas calculadas: números, [Nome da coluna], + - * / e parênteses. Sem eval, sem funções.
/// Devolve null se a expressão for inválida ou citar uma coluna sem valor numérico.
/// </summary>
public static class ExpressaoPratica
{
    public static double? Avaliar(string expressao, IReadOnlyDictionary<string, double> colunas)
    {
        var p = new Leitor(expressao, colunas);
        try
        {
            var valor = p.Soma();
            p.PularEspacos();
            return p.Fim ? valor : null;
        }
        catch (FormatException)
        {
            return null;
        }
    }

    private sealed class Leitor(string texto, IReadOnlyDictionary<string, double> colunas)
    {
        private int pos;
        public bool Fim => pos >= texto.Length;

        public void PularEspacos() { while (!Fim && char.IsWhiteSpace(texto[pos])) pos++; }

        private bool Ler(char c)
        {
            PularEspacos();
            if (Fim || texto[pos] != c) return false;
            pos++;
            return true;
        }

        public double Soma()
        {
            var valor = Produto();
            while (true)
                if (Ler('+')) valor += Produto();
                else if (Ler('-')) valor -= Produto();
                else return valor;
        }

        private double Produto()
        {
            var valor = Fator();
            while (true)
                if (Ler('*')) valor *= Fator();
                else if (Ler('/')) valor /= Fator();
                else return valor;
        }

        private double Fator()
        {
            if (Ler('-')) return -Fator();
            if (Ler('('))
            {
                var dentro = Soma();
                return Ler(')') ? dentro : throw new FormatException();
            }
            if (Ler('['))
            {
                var fim = texto.IndexOf(']', pos);
                if (fim < 0) throw new FormatException();
                var nome = texto[pos..fim].Trim();
                pos = fim + 1;
                return colunas.TryGetValue(nome, out var v) ? v : throw new FormatException();
            }
            PularEspacos();
            var inicio = pos;
            while (!Fim && (char.IsDigit(texto[pos]) || texto[pos] == '.')) pos++;
            return double.TryParse(texto[inicio..pos], NumberStyles.Float, CultureInfo.InvariantCulture, out var numero)
                ? numero : throw new FormatException();
        }
    }
}
