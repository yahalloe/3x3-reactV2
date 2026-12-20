export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" aria-hidden="true">
      <use href={"/archive-icons.svg#" + name} />
    </svg>
  );
}
export function ShelfIcon({ slug }: { slug: string }) {
  return (
    <Icon
      name={
        (
          {
            favorites: "star",
            romcom: "heart",
            drama: "drama",
            music: "music",
          } as Record<string, string>
        )[slug] ?? "star"
      }
    />
  );
}
export function Mark({ children }: { children: string }) {
  return (
    <span>
      {children}
      <svg viewBox="0 0 156 16" preserveAspectRatio="none" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2 11Q53 -3 132 4Q150 6 154 10Q155 12 147 11Q81 3 10 15Q-1 16 2 11"
        />
      </svg>
    </span>
  );
}
