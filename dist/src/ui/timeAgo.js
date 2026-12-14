const DIVISIONS = [
    {
        amount: 60,
        unit: 'second'
    },
    {
        amount: 60,
        unit: 'minute'
    },
    {
        amount: 24,
        unit: 'hour'
    },
    {
        amount: 7,
        unit: 'day'
    },
    {
        amount: 4.34524,
        unit: 'week'
    },
    {
        amount: 12,
        unit: 'month'
    },
    {
        amount: Number.POSITIVE_INFINITY,
        unit: 'year'
    }
];
/** "3 tháng trước" / "3 months ago" for canvas text, where Discord timestamps do not render. */ export function timeAgo(timestamp, locale, now = Date.now()) {
    const format = new Intl.RelativeTimeFormat(locale, {
        numeric: 'auto'
    });
    let duration = (timestamp - now) / 1000;
    for (const division of DIVISIONS){
        if (Math.abs(duration) < division.amount) {
            return format.format(Math.round(duration), division.unit);
        }
        duration /= division.amount;
    }
    return format.format(Math.round(duration), 'year');
}
