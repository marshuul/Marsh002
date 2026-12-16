export interface OptionsQuestionItem {
  question: string;
  /** Up to 6 options. */
  options: string[];
  /** Zero-based index into `options`  -  only set when the assistant has a genuine, confident pick. */
  recommended?: number;
}

export interface OptionsSkillOutput {
  skill: "options";
  /** 1 to 4 related questions, presented as a paginated gallery. */
  questions: OptionsQuestionItem[];
}

/** The server stores the fact before this artifact is ever sent, so the card only displays it. */
export interface MemorySaveSkillOutput {
  skill: "memory_save";
  text: string;
}
