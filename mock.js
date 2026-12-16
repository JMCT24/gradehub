// Demo data. Each call nudges a couple of grades so you can see deltas, the feed and sparklines move.
let tick = 0;
const base = [
  ["400 Chemistry Honors", "SCI501-544A-002", "Lewis, David", "C201", 83.28],
  ["400 English 10 Honors", "ENG106-244A-003", "Janosco, M. Francis", "B212", 89.2],
  ["400 Geometry Honors", "MAT301-144A-001", "Okafor, Dana", "A104", 94.6],
  ["400 World History", "HIS201-244A-004", "Brandt, Lee", "D110", 76.4],
  ["400 Spanish III", "LAN303-144A-002", "Reyes, Marta", "B118", 91.1],
];
const letter = (p) => p >= 93 ? "A" : p >= 90 ? "A-" : p >= 87 ? "B+" : p >= 83 ? "B" : p >= 80 ? "B-" : p >= 77 ? "C+" : p >= 73 ? "C" : "C-";
const iso = (d) => new Date(Date.now() - d * 864e5).toISOString();
export default function mock() {
  tick++;
  return base.map(([name, course, teacher, room, pct], i) => {
    const p = Math.round((pct + (((tick * (i + 3)) % 7) - 3) * 0.35) * 100) / 100;
    return { name, course, term: "S1", teacher, room, pct: p, letter: letter(p), abs: "0", tdy: "0", dsm: "0",
      assignments: [["Unit Test", 3, 100, 88], ["Quiz", 8, 30, 27], ["Homework", 1, 10, null]].map(([n, d, pts, sc]) => ({
        name: n, due: iso(d), score: sc == null ? "Ungraded" : `${sc}/${pts}`, pct: sc == null ? null : Math.round(sc / pts * 1000) / 10 })) };
  });
}
