// One demo account for Google Play reviewers, who can't receive our emailed codes.
// For this email we skip sending a code and sign in with a password built from the
// code they type, so the fixed code 123456 works and any other code fails.
export const DEMO_EMAIL = "demo@stocky.apnishop.in";

export const isDemoEmail = (email: string) =>
  email.trim().toLowerCase() === DEMO_EMAIL;

export const demoPassword = (code: string) => `stocky-review-${code}`;
