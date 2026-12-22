// Survey reminder (Kimber 2026-12-22): a full-screen pop-up on app open plus a card at the top of Home.
// All wording, links and dates live here. The pop-up stops after LAST_DAY and the Home card after HOME_LAST_DAY,
// so nothing has to be deleted by hand. For another survey, change ID so old "finished" marks don't count.
const ID = "blueprint-2027";
const PREFERRED_DAY = "2026-12-23";
const LAST_DAY = "2026-12-25";
const HOME_LAST_DAY = "2026-12-27"; // Kimber wants it off Home on Monday, December 28

export const SURVEY_TITLE = "Your 2027 starts here";
export const SURVEY_LINKS = {
  stylist: "https://form.jotform.com/263543947194064",
  support: "https://form.jotform.com/263544467555063",
};

export type Survey = { url: string; body: string; due: string };

export const popupIsOn = (today: string) => today <= LAST_DAY;
export const homeCardIsOn = (today: string) => today <= HOME_LAST_DAY;

const due = (today: string) =>
  today <= PREFERRED_DAY ? "Please finish by Wednesday, December 23. The final deadline is Friday, December 25."
    : today <= LAST_DAY ? "The final deadline is Friday, December 25."
      : "The final deadline was Friday, December 25.";

/** The survey for this role, or null for managers, who don't take one. */
export function surveyFor(role: string, today: string): Survey | null {
  if (role !== "stylist" && role !== "support") return null;
  return {
    url: SURVEY_LINKS[role],
    // The front desk form doesn't say how long it takes, so only stylists get the 30 minutes line.
    body: role === "stylist"
      ? "Your annual review survey is ready. Set aside about 30 minutes and give it real thought."
      : "Your annual review survey is ready. Give it real thought.",
    due: due(today),
  };
}

/** Settings-table keys that mark people finished: this prefix plus their staff id. */
export const SURVEY_DONE_PREFIX = `survey-done:${ID}:`;
export const surveyDoneKey = (staffId: string) => SURVEY_DONE_PREFIX + staffId;
