const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const generateRandomId = (): string => {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)!.value;

  const dateTime =
    get("year") +
    get("month") +
    get("day") +
    get("hour") +
    get("minute") +
    get("second");

  const randomLetters = Array.from(
    { length: 4 },
    () => LETTERS[Math.floor(Math.random() * LETTERS.length)]
  ).join("");

  return `${dateTime}${randomLetters}`;
};

export { generateRandomId };
