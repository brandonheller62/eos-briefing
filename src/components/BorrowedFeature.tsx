import { config } from "@/config";
import { Placeholder } from "./ui";

// [BRANDON: once you pick the classmate's feature, describe it to Claude and it gets built here.]
export function BorrowedFeature() {
  const { feature, classmate, link } = config.borrowed;
  return (
    <div className="panel p-6">
      <Placeholder>[BRANDON: the borrowed feature goes here]</Placeholder>
      <p className="src mt-3">
        {feature} inspired by{" "}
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
