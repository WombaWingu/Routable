// Concept mock switcher: ?theme=dark and ?state=<name>. Elements with data-show="a b" appear only in those states.
const query = new URLSearchParams(location.search);
document.documentElement.dataset.theme = query.get("theme") === "dark" ? "dark" : "light";
if (query.get("state")) document.body.dataset.state = query.get("state");
const state = document.body.dataset.state;
for (const element of document.querySelectorAll("[data-show]")) element.toggleAttribute("hidden", !element.dataset.show.split(" ").includes(state)); // the attribute, so SVG parts hide too
