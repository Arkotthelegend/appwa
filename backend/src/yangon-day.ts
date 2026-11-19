const yangon = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit' });

export const yangonDay = (time: Date) => yangon.format(time);
