// Public pages on stocky.apnishop.in (the site lives in /website). The Play listing uses these too.
export const LINKS = {
  privacyPolicy: "https://stocky.apnishop.in/privacy/",
  /** Play also asks for a web page where people can request account deletion. */
  deleteAccountWeb: "https://stocky.apnishop.in/delete-account/",
  supportEmail: "stocky@happpening.com",
  /** Latest store release, read by the app to offer an update (edit website/version.json on each release). */
  latestVersion: "https://stocky.apnishop.in/version.json",
  playStoreApp: "market://details?id=com.stocky.home",
  playStoreWeb: "https://play.google.com/store/apps/details?id=com.stocky.home",
} as const;
