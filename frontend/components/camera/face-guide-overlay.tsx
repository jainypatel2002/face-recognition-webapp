export function FaceGuideOverlay({
  label = "Center one face inside the guide",
}: {
  label?: string;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
      <div className="h-[62%] w-[72%] rounded-[45%] border-[3px] border-white/75 shadow-[0_0_0_9999px_rgba(2,10,18,0.32)]" />
      <div className="mt-6 rounded-full bg-slate-950/55 px-4 py-2 text-xs font-medium tracking-wide text-white">
        {label}
      </div>
    </div>
  );
}

