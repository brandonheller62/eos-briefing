import { config } from "@/config";

export function BorrowedFeature() {
  const { feature, classmate, link } = config.borrowed;
  return (
    <div className="panel p-6">
      <p>
        The <a className="underline decoration-line underline-offset-2 hover:text-accent" href="#heatmap">correlation heatmap in section 4</a> shows
        how closely each class holding and JPM moved together day to day, so you can see at a glance
        which positions actually diversify PLTR.
      </p>
      <p className="src mt-3">
        {feature.charAt(0).toUpperCase() + feature.slice(1)} inspired by{" "}
        {link ? (
          <a className="underline decoration-line underline-offset-2 hover:text-accent" href={link}>
            {classmate}&apos;s briefing
          </a>
        ) : (
          <>{classmate}&apos;s briefing</>
        )}
        .
      </p>
    </div>
  );
}
