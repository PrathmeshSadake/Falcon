type Status = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";

export const isActive = (status?: Status) =>
  status === "PENDING" || status === "RUNNING";

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatDate = (date: Date) => dateFormat.format(date);
