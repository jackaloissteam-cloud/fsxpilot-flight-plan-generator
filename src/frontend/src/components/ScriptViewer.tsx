import { ScrollArea } from "@/components/ui/scroll-area";

interface ScriptViewerProps {
  script: string;
}

export function ScriptViewer({ script }: ScriptViewerProps) {
  const lineCount = script.split("\n").length;
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1).join(
    "\n",
  );

  return (
    <ScrollArea className="flex-1 h-[420px] lg:h-[calc(100vh-320px)]">
      <div className="flex text-xs font-mono" data-ocid="script.editor">
        {/* Line numbers as a single pre */}
        <pre
          className="select-none pr-3 pl-3 py-3 text-right leading-5 text-muted-foreground/40 border-r border-border/50 shrink-0 min-w-[36px]"
          aria-hidden="true"
        >
          {lineNumbers}
        </pre>
        {/* Code as a single pre */}
        <pre className="flex-1 px-3 py-3 text-foreground/85 leading-5 whitespace-pre overflow-x-auto">
          {script}
        </pre>
      </div>
    </ScrollArea>
  );
}
