import { PROJECT } from '@/constants/project';

export function ProjectIntro() {
  return (
    <section
      aria-labelledby="project-title"
      className="w-full max-w-3xl border-l-2 border-signal pl-6 sm:pl-10"
    >
      <h1
        id="project-title"
        className="text-5xl font-bold tracking-[0.06em] text-foreground sm:text-7xl"
      >
        {PROJECT.title}
      </h1>
      <p className="mt-5 max-w-xl text-sm font-medium leading-relaxed tracking-wider text-muted sm:text-base">
        {PROJECT.tagline}
      </p>
      <p className="mt-10 font-mono text-xs tracking-widest text-signal">
        DAY 01 / PROJECT FOUNDATION
      </p>
    </section>
  );
}
