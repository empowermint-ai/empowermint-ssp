export default function ProgressStrip({ completedFlags }: { completedFlags: boolean[] }) {
  return (
    <div className="mt-3 flex gap-[5px]">
      {Array.from({ length: 5 }).map((_, i) => {
        const done = completedFlags[i] ?? false;
        return (
          <span
            key={i}
            className={`flex-1 h-[6px] rounded-[3px] ${done ? 'bg-done dark:bg-[#3C8F6B]' : 'bg-line'}`}
          />
        );
      })}
    </div>
  );
}
