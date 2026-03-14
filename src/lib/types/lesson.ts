export type LessonBlockType = "text" | "list" | "example" | "practice" | "tip" | "warning";

type LessonBlockBase = {
  type: LessonBlockType;
  title?: string;
};

export type LessonBlock =
  | (LessonBlockBase & {
      type: "text";
      content: string;
    })
  | (LessonBlockBase & {
      type: "list";
      items: string[];
    })
  | (LessonBlockBase & {
      type: "example";
      content: string;
      code?: string;
    })
  | (LessonBlockBase & {
      type: "practice";
      instruction: string;
    })
  | (LessonBlockBase & {
      type: "tip";
      content: string;
    })
  | (LessonBlockBase & {
      type: "warning";
      content: string;
    });

export type LessonContent = {
  title: string;
  objective: string;
  blocks: LessonBlock[];
};

export type LessonImageKind = "photo" | "illustration" | "none";

export type LessonImagePlan = {
  shouldGenerate: boolean;
  kind: LessonImageKind;
  prompt: string;
  altText: string;
  caption: string | null;
};

export type LessonImageAsset = {
  id: string;
  kind: Exclude<LessonImageKind, "none">;
  url: string;
  altText: string;
  caption: string | null;
  width: number;
  height: number;
};
