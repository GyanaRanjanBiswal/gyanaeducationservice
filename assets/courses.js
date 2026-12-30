// College, PG and PhD area of the website (one button on the home page).
// Each semester, year, CPET page or university is a page you manage in Admin > Recruitments,
// under the group name below, e.g. "+3 (NEP)" > "Commerce Semester 1", "PG" > "M.Com Semester 1" or "CPET".
// Inside a page, "Subjects on this page" makes the sections (paper types for +3 and PG, subjects for CPET).
// To change any text here, edit it and upload this one file to GitHub. To hide a group, set show: false.
window.GES_COLLEGE = {
  button: "+2, +3, PG & PhD",
  title: "+2, +3 (NEP), PG, CPET and PhD Admission",
  about: "Notes, practice sets, solved question papers and admission news for +2, +3 degree, PG entrance and PhD admission in Odisha."
};
window.GES_COURSES = {
  "+2 (CHSE)": {
    show: true,
    name: "Council of Higher Secondary Education, Odisha",
    page: "+2 {name}",            // page heading, e.g. "+2 Commerce 1st Year"
    tag: "CHSE Odisha",
    courses: ["Commerce", "Arts", "Science"]
  },
  "+3 (NEP)": {
    show: true,
    name: "Four-year +3 degree under NEP 2020, Odisha",
    page: "+3 {name}",            // e.g. "+3 Commerce Semester 1"
    tag: "+3 NEP Odisha",
    courses: ["Commerce", "Arts", "Science"],
    // names of the parts inside each paper type, in this order
    parts: { package: "Full paper package", notes: "Notes", internal: "Internal exam", practice: "Practice sets", pyq_odisha: "Solved question papers (question and answer)", pyq_india: "Previous year question papers", mock: "Mock tests" }
  },
  "PG": {
    show: true,
    name: "PG courses (4 semesters) and CPET entrance, Odisha",
    page: "{name}",               // e.g. "M.Com Semester 1", "CPET"
    tag: "PG Odisha, CPET",
    courses: ["M.Com", "M.A.", "M.Sc."],
    parts: { package: "Full package", notes: "Notes", internal: "Internal exam", practice: "Practice sets", pyq_odisha: "Solved question papers (question and answer)", pyq_india: "Previous year question papers (PYQs)", mock: "Mock tests" }
  },
  "PhD Admission": {
    show: true,
    name: "PhD admission in Odisha universities",
    page: "{name}",
    tag: "PhD Admission Odisha",
    title: "{name} Admission: Notification, Eligibility, Seats and Last Date",
    courses: []
  }
};
