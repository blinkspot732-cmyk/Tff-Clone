// Known disposable/temporary email domains
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com','guerrillamail.com','guerrillamail.net','guerrillamail.org','guerrillamail.biz','guerrillamail.de','guerrillamail.info',
  'tempmail.com','temp-mail.org','temp-mail.io','throwam.com','throwaway.email','spamgourmet.com',
  'yopmail.com','yopmail.fr','cool.fr.nf','jetable.fr.nf','nospam.ze.tc','nomail.xl.cx','mega.zik.dj','speed.1s.fr',
  'trashmail.com','trashmail.at','trashmail.io','trashmail.me','trashmail.net','trashmail.org',
  'maildrop.cc','mailnull.com','mailnesia.com','mailtemp.net','mailtemp.info',
  '10minutemail.com','10minutemail.net','10minutemail.co.uk','10minutemail.de','10minutemail.us',
  'sharklasers.com','guerrillamailblock.com','grr.la','spam4.me','dispostable.com',
  'fakeinbox.com','getairmail.com','tempr.email','discard.email','spamex.com',
  'spaml.de','mailblocks.com','trashmail.io','tempinbox.co.uk','bugmenot.com',
  'mt2015.com','mt2014.com','mailnew.com','mail-temporaire.fr','tempemail.net',
  'spamevader.com','spamfighter.tk','spam.la','spam.org.tr','spaml.com',
  'inoutmail.de','inoutmail.eu','inoutmail.info','inoutmail.net',
  'nwldx.com','nwytg.net','teleworm.us','dayrep.com','einrot.com',
  'fleckens.hu','gustr.com','superrito.com','armyspy.com','cuvox.de',
  'dayrep.com','einrot.com','fleckens.hu','gustr.com','rhyta.com',
  'superrito.com','teleworm.us','armyspy.com','cuvox.de','dayrep.com',
  'trbvr.com','0-mail.com','0815.ru','0clickemail.com','zetmail.com',
  'mailsac.com','harakirimail.com','spam.su','nospamfor.us','kasmail.com',
  'tempalias.com','spamfree24.org','maileater.com','mailscrap.com','no-spam.ws',
  'nobulk.com','noclickemail.com','nospammail.net','notmailinator.com','nowmymail.com',
  'objectmail.com','obobbo.com','odnorazovoe.ru','one-time.email','oneoffmail.com',
]);

export function isDisposableEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return false;
  if (DISPOSABLE_DOMAINS.has(domain)) return true;
  // Check for common disposable patterns
  if (/^(temp|trash|fake|spam|junk|throwaway|noreply|no-reply)\./i.test(domain)) return true;
  if (/\.(tk|cf|gq|ml)$/.test(domain)) return true; // Free TLDs often used for disposable
  return false;
}

export function getEmailRejectionReason(email: string): string {
  return `This email address appears to be from a temporary or disposable email service. We require a permanent email address to:\n• Verify your identity\n• Send important account notifications\n• Help recover your account if needed\n• Protect our community from fraud\n\nPlease use a genuine email from providers like Gmail, Outlook, Yahoo, or your company email.`;
}
