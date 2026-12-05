export const CODE_LANGUAGE_IDS = ["c", "cpp", "java", "python", "javascript"] as const;
export type CodeLanguage = (typeof CODE_LANGUAGE_IDS)[number];

export const CODE_LANGUAGES = {
  c: { label: "C", filename: "main.c", starter: "int main(void) {\n    // Your code here\n    return 0;\n}\n" },
  cpp: { label: "C++", filename: "main.cpp", starter: "int main() {\n    // Your code here\n    return 0;\n}\n" },
  java: { label: "Java", filename: "Main.java", starter: "class Main {\n    public static void main(String[] args) {\n        // Your code here\n    }\n}\n" },
  python: { label: "Python", filename: "main.py", starter: "def main():\n    pass  # Your code here\n\n\nif __name__ == \"__main__\":\n    main()\n" },
  javascript: { label: "JavaScript", filename: "main.js", starter: "function main() {\n    // Your code here\n}\n\nmain();\n" },
} satisfies Record<CodeLanguage, { label: string; filename: string; starter: string }>;
