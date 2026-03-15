import { afterEach, describe, expect, it } from "vitest";
import {
  isLegacyCourseCreationEnabled
} from "@/modules/courses/presentation/http/utils/legacy-course-creation";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("legacy-course-creation flag", () => {
  it("desabilita legado por default quando catalog mode esta ativo", () => {
    process.env.CATALOG_MODE_ENABLED = "1";
    delete process.env.LEGACY_COURSE_CREATION_ENABLED;

    expect(isLegacyCourseCreationEnabled()).toBe(false);
  });

  it("habilita legado por default quando catalog mode esta inativo", () => {
    process.env.CATALOG_MODE_ENABLED = "0";
    delete process.env.LEGACY_COURSE_CREATION_ENABLED;

    expect(isLegacyCourseCreationEnabled()).toBe(true);
  });

  it("respeita override explicito", () => {
    process.env.CATALOG_MODE_ENABLED = "1";
    process.env.LEGACY_COURSE_CREATION_ENABLED = "1";
    expect(isLegacyCourseCreationEnabled()).toBe(true);

    process.env.LEGACY_COURSE_CREATION_ENABLED = "0";
    expect(isLegacyCourseCreationEnabled()).toBe(false);
  });
});
