'use strict';

// Customer-facing system mail keeps a single monitored reply destination.
const CUSTOMER_REPLY_TO = 'service@alsvidbike.com';
const footers = {
  de: 'Bei Fragen antworten Sie einfach auf diese E-Mail oder kontaktieren Sie uns unter',
  en: 'If you need assistance, reply to this email or contact us at',
  zh: '如需帮助，请直接回复本邮件，或联系我们：',
};

function customerMail(message, locale) {
  const footer = footers[locale] || footers.de;
  const separator = locale === 'zh' ? '' : ' ';
  return {
    ...message,
    reply_to: CUSTOMER_REPLY_TO,
    text: `${message.text}\n\n${footer}${separator}${CUSTOMER_REPLY_TO}\nALSVID`,
  };
}

module.exports = { CUSTOMER_REPLY_TO, customerMail };
