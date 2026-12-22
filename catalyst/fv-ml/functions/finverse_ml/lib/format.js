"use strict";
/** Ports of backend/app/core/formatting.py */
function formatInr(amount) {
  const neg = amount < 0;
  const a = Math.abs(Number(amount));
  // Python round() is banker's rounding
  const fl = Math.floor(a), diff = a - fl;
  const whole = diff > 0.5 ? fl + 1 : diff < 0.5 ? fl : fl % 2 === 0 ? fl : fl + 1;
  let s = String(whole);
  if (s.length > 3) {
    let head = s.slice(0, -3);
    const tail = s.slice(-3), groups = [];
    while (head.length > 2) { groups.unshift(head.slice(-2)); head = head.slice(0, -2); }
    if (head) groups.unshift(head);
    s = [...groups, tail].join(",");
  }
  return `${neg ? "-" : ""}₹${s}`;
}
function formatCompactInr(amount) {
  const neg = amount < 0, a = Math.abs(Number(amount));
  let out;
  if (a >= 1e7) out = `₹${(a / 1e7).toFixed(2)} Cr`;
  else if (a >= 1e5) out = `₹${(a / 1e5).toFixed(2)} L`;
  else if (a >= 1e3) out = `₹${(a / 1e3).toFixed(1)}K`;
  else out = `₹${a.toFixed(0)}`;
  return (neg ? "-" : "") + out;
}
module.exports = { formatInr, formatCompactInr };
