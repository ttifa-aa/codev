import type { WorkspaceNode } from "@/types/workspace";

// Temporary data until the backend file API (B06, B08) is ready.
export const mockFiles: WorkspaceNode[] = [
  {
    id: "src", name: "src", type: "folder", parentId: null,
    children: [
      {
        id: "utils", name: "utils", type: "folder", parentId: "src",
        children: [
          { id: "math", name: "math.ts", type: "file", parentId: "utils", language: "typescript",
            content: "export const add = (a: number, b: number) => a + b;\n" },
        ],
      },
      { id: "index", name: "index.ts", type: "file", parentId: "src", language: "typescript",
        content: 'import { add } from "./utils/math";\n\nconsole.log(add(2, 3));\n' },
    ],
  },
  { id: "readme", name: "README.md", type: "file", parentId: null, language: "markdown",
    content: "# CoDev demo project\n" },
  { id: "py", name: "hello.py", type: "file", parentId: null, language: "python",
  content: 'def greet(name):\n    print(f"Hello, {name}")\n\ngreet("CoDev")\n' },
];
