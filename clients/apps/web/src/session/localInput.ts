/** `datetime-local` inputs work in the time of the device, without a zone. */
export const toLocalInput = (time: number) => new Date(time - new Date(time).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
