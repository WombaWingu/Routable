import { CITY } from "./test.mjs";
import AxeBuilder from "@axe-core/playwright";
import { bring, button, frames, keyboard, oneWay, rested, slowly, steps, still, tap } from "./frames.mjs";
import { ANA, BACK_BAY, BEN, dialog, expect, NORTH_END, openFeed, openTalk, phone, planned, seeWalks, test, town, wake } from "./social-town.mjs";

// The approved motion language, "Join", between people (docs/research/2026-12-21-motion/specifications.md, M10): a friend's
// idea leaves the conversation and becomes a stop of the walk, but only once that's true.
const HILL = NORTH_END[2], ADD = "Add to the walk", NO = "Not this time", ISLAND = { placeId: "ChIJ-park", name: "Langone Park", point: [42.3692, -71.0566] };
const DECIDE = "decide_lobby_place", SEND = "send_lobby_message";
const suggests = async (sb, walk, place = HILL, who = BEN) => { const id = crypto.randomUUID(); await sb.as(who, `select public.${SEND}($1, $2, null, $3)`, [id, walk, JSON.stringify(place)]); return id; };
const says = (sb, walk, words, who = BEN) => sb.as(who, `select public.${SEND}($1, $2, $3)`, [crypto.randomUUID(), walk, words]);
const inWalk = async (sb, walk) => (await sb.db.query("select stops from public.lobbies where id = $1", [walk])).rows[0].stops.map(stop => stop.name);

/** Holds what's sent to the server until `let go`, or lets none of it through. */
const to = call => new RegExp(`/${call}(\\?|$)`);
async function hold(page, call, how = "answer", method = "POST") {
  let go; const until = new Promise(done => { go = done; });
  await page.route(to(call), async route => { if (route.request().method() !== method) return route.fallback(); await until; return how === "refuse" ? route.abort() : route.fallback(); });
  return go;
}
/** Ana's walk with Ben, open on her phone at its conversation, where Ben has suggested Copp's Hill Terrace. */
async function asked(browser, { stops = NORTH_END.slice(0, 2), before = [], after = [], ...options } = {}) {
  const sb = await town(), walk = await planned(sb);
  if (stops.length !== 2) await sb.as(ANA, "select public.edit_lobby($1, 1, $2, null, $3)", [walk, "Saturday in the North End", JSON.stringify(stops)]);
  for (const words of before) await says(sb, walk, words);
  const idea = await suggests(sb, walk);
  for (const words of after) await says(sb, walk, words);
  const ana = await phone(browser, sb, ANA, options), talk = await openTalk(ana.page), card = talk.locator(".suggested:not([inert])"); // inert: the picture of the card as it was, on its way out
  await expect(button(card, ADD)).toBeVisible();
  await talk.evaluate(el => Promise.all(el.getAnimations().map(run => run.finished)));
  return { sb, walk, idea, talk, card, ...ana };
}
const calls = (log, call) => log.filter(entry => entry.path.endsWith(`/rpc/${call}`));
const strip = talk => talk.locator(".talk-plan li"), field = talk => talk.getByRole("textbox", { name: "Message" }), scrolled = page => page.evaluate(() => scrollY);

/** For `frames`: the idea's picture on its way, the card it left, and the walk's stops above. */
const idea = () => {
  const page = document.querySelector("dialog.walk-talk"), mid = el => { const { x, y, width, height } = el.getBoundingClientRect(); return [x + width / 2, y + height / 2, width]; }, seen = el => Number(getComputedStyle(el).opacity);
  const flies = page.querySelector(".idea-flies"), card = page.querySelector(".suggested:not([inert])"), art = card.querySelector(".suggested-art"), stops = [...page.querySelectorAll(".talk-plan li")], number = stops.at(-1).querySelector(".stop-badge");
  const [over, last] = stops.slice(-2).map(el => el.getBoundingClientRect()), waiting = card.querySelector(".plan-primary .says > :last-child");
  return { flies: flies && [...mid(flies), seen(flies)], art: mid(art), own: seen(art), number: mid(number), lit: seen(number) * seen(stops.at(-1)), stops: stops.length, first: stops[0].getBoundingClientRect().left,
    gap: Math.round(last.left - over.right), word: waiting && getComputedStyle(waiting).color,
    status: card.dataset.status, top: Math.round(card.getBoundingClientRect().top), scrolled: Math.round(page.querySelector(".page-sheet-scroll").scrollTop) };
};
const apart = ([x, y], [a, b]) => Math.hypot(x - a, y - b);

test.describe("saying yes to a friend's idea", () => {
  test("Add says it's asking at once, and nothing claims the stop before the server has said yes", async ({ browser }) => {
    const { page, talk, card, log } = await asked(browser), answer = await hold(page, DECIDE), other = await button(card, NO).boundingBox();
    await button(card, ADD).tap();
    const pressed = button(card, "Adding…");
    await expect(pressed).toBeVisible();
    await expect(pressed).toBeFocused(); // it waits, but it's still there under your finger
    await expect(pressed).toHaveAttribute("aria-disabled", "true");
    await expect(button(card, NO)).toBeDisabled();
    expect(await button(card, NO).boundingBox(), "what's beside it doesn't move").toEqual(other);
    await expect(talk.getByRole("status").filter({ hasText: "Adding." })).toHaveCount(1); // said to a screen reader
    await tap(pressed); // again, out of impatience
    const { x, y, width, height } = await pressed.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.waitForTimeout(700);
    expect(await pressed.evaluate(el => [getComputedStyle(el).scale, getComputedStyle(el).filter]), "it doesn't answer while it can't do anything").toEqual(["none", "none"]);
    await page.mouse.up();
    await expect(strip(talk)).toHaveCount(2);
    await expect(card).toHaveAttribute("data-status", "suggested");
    expect(await talk.innerText()).not.toMatch(/stop 3|added/i);
    answer();
    await expect(card).toHaveAttribute("data-status", "added");
    await expect(strip(talk)).toHaveCount(3);
    await expect(card).toContainText("Stop 3, added by you");
    await expect(talk.getByRole("status").filter({ hasText: "Copp’s Hill Terrace is stop 3." })).toHaveCount(1);
    await expect(card.locator(".suggested-place")).toBeFocused(); // the button is gone; the place isn't
    expect(calls(log, DECIDE)).toHaveLength(1);
  });

  const wide = { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false };
  for (const [where, options] of [["a strip with room", { ...wide }], ["a strip that has to scroll for it", {}], ["the fifth stop", { stops: [...NORTH_END.slice(0, 2), ...BACK_BAY] }]])
    test(`its picture travels to the number it has now, once the server has said yes: ${where}`, async ({ browser }) => {
      const { page, talk, card, walk, sb } = await asked(browser, { before: ["Ten by the church?", "Or eleven."], ...options }), answer = await hold(page, DECIDE);
      const n = await strip(talk).count();
      await button(card, ADD).click();
      await expect(button(card, "Adding…")).toBeVisible();
      await slowly(page, .2);
      const seen = await frames(page, idea, async () => answer(), 2600), air = seen.filter(now => now.flies);
      expect(seen.findIndex(now => now.status === "added"), "never before the answer").toBeLessThanOrEqual(seen.findIndex(now => now.flies));
      expect(air.length).toBeGreaterThan(8);
      expect(apart(air[0].flies, air[0].art), "it sets off from the card").toBeLessThan(60);
      oneWay(air.map(now => now.flies[1]));
      oneWay(air.map(now => now.flies[2]));
      expect(apart(air.at(-1).flies, air.at(-1).number), "it lands on its number").toBeLessThanOrEqual(4);
      for (const now of air) {
        if (apart(now.flies, now.art) < 60) expect(now.own, "one picture, not two").toBeLessThan(.05);
        if (now.lit > .05) expect(apart(now.flies, now.number), "the number takes over from the picture where it stands").toBeLessThan(16);
      }
      const last = seen.at(-1);
      expect([last.flies, last.own, last.lit, last.stops]).toEqual([null, 1, 1, n + 1]);
      expect(steps(seen.map(now => now.gap)), "the stops are one string: the new one comes in behind the others, never over them").toHaveLength(1);
      expect(steps(seen.map(now => now.top)), "what you're reading stays where it is").toHaveLength(1);
      expect(steps(seen.map(now => now.scrolled))).toHaveLength(1);
      const box = await strip(talk).last().boundingBox(), list = await talk.locator(".talk-plan ol").boundingBox();
      expect(box.x + box.width, "the new stop is in sight").toBeLessThanOrEqual(list.x + list.width + 1);
      if (options.stops) { // the others make room: they glide, they don't jump
        const way = steps(seen.map(now => now.first));
        oneWay(way);
        expect(way.length).toBeGreaterThan(5);
      }
      expect(await inWalk(sb, walk)).toHaveLength(n + 1);
    });

  for (const choice of [ADD, NO]) test(`“${choice}”: the card's buttons go, what stands under it closes up, and no words lie over others`, async ({ browser }) => {
    const { page, card } = await asked(browser, { after: ["What do you think?"] }), answer = await hold(page, DECIDE);
    await button(card, choice).tap();
    await slowly(page, .2);
    const around = () => {
      const card = document.querySelector(".suggested:not([inert])"), old = document.querySelector(".suggested[inert]"), foot = card.closest("li").querySelector(".comment-foot");
      const y = el => Math.round(el.getBoundingClientRect().top * 2) / 2, seen = el => getComputedStyle(el).visibility === "hidden" ? 0 : +getComputedStyle(el).opacity;
      return { foot: y(foot), next: y(document.querySelector(".talk > li:last-child")), words: seen(card.querySelector("small")), mark: seen(card.querySelector(".suggested-place > svg")),
        old: old && { opacity: seen(old), words: seen(old) * seen(old.querySelector("small")), mark: seen(old) * seen(old.querySelector(".suggested-place > svg")), room: y(foot) - old.querySelector(".suggested-do").getBoundingClientRect().bottom } };
    };
    const seen = await frames(page, around, async () => answer(), 1600), going = seen.filter(now => now.old);
    for (const what of ["foot", "next"]) {
      const way = steps(seen.map(now => now[what]));
      oneWay(way);
      expect(way[0] - way.at(-1), what).toBeGreaterThan(40);
      expect(way.length, what).toBeGreaterThan(5);
    }
    expect(steps(going.map(now => now.old.opacity)).length, "what it was fades").toBeGreaterThan(5);
    expect(Math.min(...going.filter(now => now.old.opacity > .25).map(now => now.old.room)), "nothing passes through its buttons while they can be read").toBeGreaterThan(8);
    for (const what of ["words", "mark"]) {
      expect(Math.max(...going.map(now => Math.min(now[what], now.old[what]))), `${what}: never the old ones and the new at once`).toBeLessThan(.1);
      expect(steps(seen.filter(now => now.foot !== seen[0].foot || now.old).map(now => now[what])).length, `${what}: the new ones fade in`).toBeGreaterThan(3);
      expect(seen.at(-1)[what]).toBe(1);
    }
  });

  test("a yes that doesn't get through says so beside its button, which works again", async ({ browser }) => {
    const { page, talk, card } = await asked(browser, { before: ["Ten by the church?", "Or eleven.", "Wherever you like."] }), answer = await hold(page, DECIDE, "refuse");
    await button(card, ADD).tap();
    const seen = await frames(page, idea, async () => { answer(); await expect(card.getByRole("alert")).toHaveText("Couldn’t reach ontheway. Try again."); }, 600);
    expect(seen.some(now => now.flies || now.stops > 2)).toBe(false);
    expect(steps(seen.map(now => now.word)), "a word that's leaving keeps the colour it can be read in").toHaveLength(1);
    await expect(button(card, ADD)).toBeFocused();
    await expect(button(card, ADD)).not.toHaveAttribute("aria-disabled");
    await expect(button(card, NO)).toBeEnabled();
    const [why, pressed, whole, foot] = await Promise.all([card.getByRole("alert"), button(card, ADD), card, talk.locator(".talk-foot")].map(el => el.boundingBox()));
    expect(why.y - pressed.y).toBeLessThan(whole.height);
    expect(why.y + why.height, "in sight, over the box you write in").toBeLessThanOrEqual(foot.y + 1);
    await page.unroute(to(DECIDE));
    await button(card, ADD).tap();
    await expect(card).toHaveAttribute("data-status", "added");
    await expect(card.getByRole("alert")).toHaveCount(0);
  });

  test("a full walk: why it can't, beside the button", async ({ browser }) => {
    const { talk, card } = await asked(browser, { stops: [...NORTH_END.slice(0, 2), ...BACK_BAY, ISLAND] });
    await button(card, ADD).tap();
    await expect(card.getByRole("alert")).toHaveText("This walk has five stops. Take one out first.");
    await expect(strip(talk)).toHaveCount(5);
    await expect(button(card, ADD)).toBeFocused();
  });

  for (const [what, add, says, n] of [["turned it down", false, "Not this time, said Ben", 2], ["added it", true, "Stop 3, added by Ben", 3]])
    test(`someone else ${what} first: said beside the card, and nothing travels`, async ({ browser }) => {
      const { sb, walk, idea: id, page, talk, card } = await asked(browser);
      await sb.as(ANA, "select public.set_lobby_editing($1, $2, true)", [walk, BEN]);
      await sb.as(BEN, `select public.${DECIDE}($1, $2)`, [id, add]);
      const seen = await frames(page, idea, async () => { await button(card, ADD).tap(); await expect(card).toContainText(says); }, 700);
      expect(seen.some(now => now.flies)).toBe(false);
      await expect(card.getByRole("alert")).toHaveText("Someone else had already decided that one.");
      await expect(strip(talk)).toHaveCount(n);
      await expect(card.locator(".suggested-place")).toBeFocused();
    });

  test("the answer got lost on its way: asked again it's in the walk, and nobody else is said to have decided", async ({ browser }) => {
    const { sb, idea: id, page, talk, card, walk } = await asked(browser);
    await page.route(to(DECIDE), async route => { await sb.as(ANA, `select public.${DECIDE}($1, true)`, [id]); return route.abort(); }, { times: 1 });
    await button(card, ADD).tap();
    await expect(card.getByRole("alert")).toHaveText("Couldn’t reach ontheway. Try again.");
    await button(card, ADD).tap();
    await expect(card).toContainText("Stop 3, added by you");
    await expect(card.getByRole("alert")).toHaveCount(0);
    await expect(strip(talk)).toHaveCount(3);
    expect(await inWalk(sb, walk)).toHaveLength(3);
  });

  test("the news comes before the answer: the card and the walk still change together", async ({ browser }) => {
    const { page, talk, card, flags } = await asked(browser);
    flags.lateAnswer = 2500; // done at once, but its answer is slow; asking again brings the news first
    const seen = await frames(page, idea, async () => {
      await button(card, ADD).tap();
      await expect(button(card, "Adding…")).toBeVisible();
      await page.waitForTimeout(300);
      await wake(page);
      await expect(strip(talk)).toHaveCount(3);
    }, 900);
    expect(seen.filter(now => now.stops === 3 && now.status !== "added")).toEqual([]);
    expect(seen.some(now => now.flies)).toBe(true);
    await expect(card.locator(".suggested-place")).toBeFocused();
    await page.waitForTimeout(1500); // the answer itself: nothing happens twice
    await expect(strip(talk)).toHaveCount(3);
    await expect(card.getByRole("alert")).toHaveCount(0);
  });

  test("the idea is taken back while your yes is on its way: it's gone, the walk stays as it was, and the page goes on", async ({ browser }) => {
    const { sb, idea: id, walk, page, talk, card } = await asked(browser), answer = await hold(page, DECIDE), broke = [];
    page.on("pageerror", error => broke.push(error.message));
    await button(card, ADD).tap();
    await expect(button(card, "Adding…")).toBeVisible();
    await sb.as(BEN, "select public.remove_lobby_message($1)", [id]);
    await wake(page);
    await expect(talk.getByText("Message removed")).toBeVisible();
    await expect(card).toHaveCount(0);
    answer();
    await page.waitForTimeout(800);
    expect(broke).toEqual([]);
    await expect(strip(talk)).toHaveCount(2);
    expect(await inWalk(sb, walk)).toHaveLength(2);
    await field(talk).fill("Never mind then");
    await button(talk, "Send").tap();
    await expect(talk.locator(".talk > li").last()).toContainText("Never mind then");
  });

  test("when no answer comes, the card says so after a while, and you can say yes again", async ({ browser }) => {
    const { page, talk, card } = await asked(browser);
    await page.route(to(DECIDE), () => {}, { times: 1 });
    await button(card, ADD).tap();
    await expect(button(card, "Adding…")).toBeVisible();
    await expect(card.getByRole("alert")).toHaveText("Couldn’t reach ontheway. Try again.", { timeout: 12_000 });
    await expect(button(card, NO)).toBeEnabled();
    await expect(strip(talk)).toHaveCount(2);
    await button(card, ADD).tap();
    await expect(strip(talk)).toHaveCount(3);
    await expect(card.getByRole("alert")).toHaveCount(0);
  });

  test("an answer that comes after all counts: the stop is in the walk, and the card takes back that it couldn't be reached", async ({ browser }) => {
    const { page, talk, card } = await asked(browser), answer = await hold(page, DECIDE);
    await button(card, ADD).tap();
    await expect(card.getByRole("alert")).toHaveText("Couldn’t reach ontheway. Try again.", { timeout: 12_000 });
    answer();
    await expect(card.getByRole("alert")).toHaveText("Your yes got through after all.", { timeout: 2000 }); // by itself: nothing is asked again before 15 s
    await expect(card).toContainText("Stop 3, added by you");
    await expect(strip(talk)).toHaveCount(3);
  });

  for (const [first, then, word, status, stops] of [[ADD, NO, "yes", "Stop 3, added by you", 3], [NO, ADD, "no", "Not this time, said you", 2]])
    test(`a ${word} that got through unheard, and then the opposite: the first one counts, and the card says so`, async ({ browser }) => {
      const { sb, idea: id, page, talk, card, walk } = await asked(browser);
      await page.route(to(DECIDE), async route => { await sb.as(ANA, `select public.${DECIDE}($1, $2)`, [id, first === ADD]); return route.abort(); }, { times: 1 });
      await button(card, first).tap();
      await expect(card.getByRole("alert")).toHaveText("Couldn’t reach ontheway. Try again.");
      await button(card, then).tap();
      await expect(card.getByRole("alert")).toHaveText(`Your ${word} got through after all.`);
      await expect(card).toContainText(status);
      await expect(strip(talk)).toHaveCount(stops);
      expect(await inWalk(sb, walk)).toHaveLength(stops);
    });

  test("Not this time waits in the same way, and leaves the walk alone", async ({ browser }) => {
    const { page, talk, card } = await asked(browser), answer = await hold(page, DECIDE);
    await button(card, NO).tap();
    await expect(button(card, "Declining…")).toBeFocused();
    await expect(button(card, ADD)).toBeDisabled();
    const seen = await frames(page, idea, async () => { answer(); await expect(card).toContainText("Not this time, said you"); }, 600);
    expect(seen.some(now => now.flies || now.stops > 2)).toBe(false);
    await expect(card.locator(".suggested-place")).toBeFocused();
    await expect(strip(talk)).toHaveCount(2);
  });

  test("with less motion nothing travels: the stop and the card are there with the answer", async ({ browser }) => {
    const { page, card } = await asked(browser, { reducedMotion: "reduce" }), answer = await hold(page, DECIDE);
    await button(card, ADD).tap();
    await slowly(page, .2);
    const seen = await frames(page, idea, async () => answer(), 1200);
    expect(seen.some(now => now.flies)).toBe(false);
    expect(seen.at(-1).stops).toBe(3);
    expect(steps(seen.map(now => now.first)).length, "at its place in one step").toBeLessThanOrEqual(2);
    const lit = steps(seen.filter(now => now.stops === 3).map(now => now.lit));
    expect(lit.length, "it fades in").toBeGreaterThan(3);
    oneWay(lit, .01);
  });

  test("you're writing meanwhile: the focus stays in your message", async ({ browser }) => {
    const { page, talk, card } = await asked(browser), answer = await hold(page, DECIDE);
    await button(card, ADD).tap();
    await field(talk).focus();
    answer();
    await expect(card).toHaveAttribute("data-status", "added");
    await expect(field(talk)).toBeFocused();
  });

  test("two ideas at once: each waits for its own answer, and both pictures land", async ({ browser }) => {
    const { sb, walk, page, talk } = await asked(browser);
    await suggests(sb, walk, ISLAND);
    await wake(page);
    const cards = talk.locator(".suggested:not([inert])"), answer = await hold(page, DECIDE);
    await expect(cards).toHaveCount(2);
    for (const i of [0, 1]) await button(cards.nth(i), ADD).tap();
    await expect(button(cards.nth(0), "Adding…")).toBeVisible(); // the second tap didn't free the first
    await expect(button(cards.nth(1), "Adding…")).toBeVisible();
    await slowly(page, .2);
    const both = () => [...document.querySelectorAll(".idea-flies")].map(el => { const { x, y, width, height } = el.getBoundingClientRect(); return [x + width / 2, y + height / 2, Number(getComputedStyle(el).opacity)]; });
    const seen = await frames(page, both, async () => { answer(); await expect(strip(talk)).toHaveCount(4); }, 2600);
    expect(Math.max(...seen.map(now => now.length))).toBe(2);
    await expect(page.locator(".idea-flies")).toHaveCount(0);
    const numbers = await talk.locator(".talk-plan .stop-badge").evaluateAll(all => all.slice(-2).map(el => { const { x, y, width, height } = el.getBoundingClientRect(); return [x + width / 2, y + height / 2]; }));
    const landed = seen.findLast(now => now.length)[0]; // the last one still in the air is about to be a number
    expect(Math.min(...numbers.map(at => apart(at, landed)))).toBeLessThanOrEqual(4);
  });
});

test.describe("leaving while the server is still being asked", () => {
  test("the conversation closed and opened again: it still says so, asks nothing twice, and the walk comes out right", async ({ browser }) => {
    const { page, card, talk, log } = await asked(browser), answer = await hold(page, DECIDE);
    await button(card, ADD).tap();
    await expect(button(card, "Adding…")).toBeVisible();
    await page.goBack();
    await expect(talk).toHaveCount(0);
    await page.locator(".talk-open").click();
    await expect(button(card, "Adding…")).toBeVisible();
    await tap(button(card, "Adding…"));
    await page.goBack();
    await expect(talk).toHaveCount(0);
    answer();
    await expect(page.locator(".editor-stops")).toContainText("Copp’s Hill Terrace");
    await page.locator(".talk-open").click();
    await expect(card).toContainText("Stop 3, added by you");
    expect(calls(log, DECIDE)).toHaveLength(1);
  });

  test("another walk opened meanwhile isn't touched by the first one's answer", async ({ browser }) => {
    const sb = await town(), walk = await planned(sb);
    await suggests(sb, walk);
    await sb.as(ANA, "select public.create_lobby($1, null, $2)", ["Sunday in Back Bay", JSON.stringify(BACK_BAY)]);
    const { page } = await phone(browser, sb, ANA);
    await seeWalks(page);
    const opens = name => page.locator(".with-friends-open", { hasText: name });
    await opens("Saturday in the North End").click();
    await page.locator(".talk-open").click();
    const answer = await hold(page, DECIDE);
    await button(page.locator(".suggested"), ADD).tap();
    await expect(button(page.locator(".suggested"), "Adding…")).toBeVisible();
    await page.goBack(); await page.goBack();
    await opens("Sunday in Back Bay").click();
    await expect(page.locator(".editor-stops")).toContainText("Public Garden");
    answer();
    await expect.poll(() => inWalk(sb, walk)).toHaveLength(3);
    await page.waitForTimeout(400);
    await expect(page.locator(".editor-stops")).toContainText("Public Garden");
    await expect(page.locator(".editor-stops")).not.toContainText("Copp’s Hill Terrace");
  });
});

test.describe("what you say", () => {
  const LONG = Array.from({ length: 9 }, (_, i) => `Line ${i + 1} of what was said before.`);
  /** For `frames`: the last row of the conversation, the one over it, and how the last one stands. */
  const rows = () => { const all = [...document.querySelectorAll(".talk > li")], [over, last] = all.slice(-2), at = el => el.getBoundingClientRect(); return { last: at(last).top, foot: at(last).bottom, over: at(over).top, high: Math.round(at(last).height), state: last.dataset.state ?? "there", text: last.textContent }; };

  for (const [where, before] of [["in a short conversation", LONG.slice(0, 1)], ["in one that has to scroll for it", LONG]])
    test(`it leaves the box at once and rises into the conversation, ${where}`, async ({ browser }) => {
      const { page, talk } = await asked(browser, { before }), answer = await hold(page, SEND);
      await page.evaluate(() => { globalThis.Date = Date.prototype.constructor; }); // the server's own clock: with the suite's, a day's heading comes and goes between the two
      await field(talk).fill("Sounds good");
      await slowly(page, .2);
      const seen = await frames(page, rows, () => button(talk, "Send").tap(), 1500), mine = seen.filter(now => now.text.includes("Sounds good"));
      await expect(field(talk)).toHaveValue("");
      expect(steps(mine.map(now => now.state))).toEqual(["sending"]);
      const way = steps(mine.map(now => Math.round(now.last * 2) / 2));
      oneWay(way);
      expect(way[0] - way.at(-1), "it rises").toBeGreaterThanOrEqual(5);
      expect(way.length).toBeGreaterThan(5);
      const others = [seen[0].last, ...mine.map(now => now.over)]; // the row that was last: it makes room, or stands still
      oneWay(others);
      if (before === LONG) expect(steps(others.map(at => Math.round(at * 2) / 2)).length, "it glides, it doesn't jump").toBeGreaterThan(5);
      const sent = await frames(page, rows, async () => { answer(); await expect(talk.locator(".talk > li").last()).toContainText(", sent"); }, 900);
      expect(steps(sent.map(now => now.state))).toEqual(["sending", "there"]);
      expect(sent.filter(now => now.state === "sending" && /, sent/.test(now.text)), "“sent” only once the server has it").toEqual([]);
      expect(steps(sent.map(now => `${now.high} ${Math.round(now.last)}`)), "and that moves nothing").toHaveLength(1);
      const foot = await talk.locator(".talk-foot").boundingBox();
      expect(sent.at(-1).foot).toBeLessThanOrEqual(foot.y + 1);
    });

  test("with less motion what you say is simply there", async ({ browser }) => {
    const { page, talk } = await asked(browser, { before: LONG, reducedMotion: "reduce" });
    await field(talk).fill("Sounds good");
    await slowly(page, .2);
    const seen = await frames(page, rows, () => button(talk, "Send").tap(), 900);
    expect(steps(seen.filter(now => now.text.includes("Sounds good")).map(now => Math.round(now.last)))).toHaveLength(1);
  });

  test("what the others say is simply there, and doesn't take you from what you're reading", async ({ browser }) => {
    const { sb, walk, page, talk } = await asked(browser, { before: LONG });
    await says(sb, walk, "I’ll bring cannoli.");
    const seen = await frames(page, rows, async () => { await wake(page); await expect(talk.locator(".talk > li").last()).toContainText("cannoli"); }, 500);
    expect(steps(seen.filter(now => now.text.includes("cannoli")).map(now => Math.round(now.last)))).toHaveLength(1);
    const foot = await talk.locator(".talk-foot").boundingBox();
    expect(seen.at(-1).foot, "you were at the end: the end is what you see").toBeLessThanOrEqual(foot.y + 1);
    await talk.locator(".page-sheet-scroll").evaluate(el => { el.scrollTop = 0; });
    const first = () => Math.round(document.querySelector(".talk > li").getBoundingClientRect().top);
    await says(sb, walk, "And a blanket.");
    const still = await frames(page, first, async () => { await wake(page); await expect(talk.locator(".talk > li").last()).toContainText("blanket"); }, 500);
    expect(steps(still)).toHaveLength(1);
  });

  test("when the others decide, what you're reading stays where it is", async ({ browser }) => {
    const { sb, idea: id, page, card } = await asked(browser, { before: LONG });
    await sb.as(BEN, `select public.${DECIDE}($1, false)`, [id]);
    const seen = await frames(page, idea, async () => { await wake(page); await expect(card).toContainText("Not this time, said Ben"); }, 500);
    expect(steps(seen.map(now => now.top))).toHaveLength(1);
    expect(seen.some(now => now.flies)).toBe(false);
  });

  test("a message that couldn't be taken back says so beside the question", async ({ browser }) => {
    const { page, talk } = await asked(browser);
    await field(talk).fill("Never mind"); await field(talk).press("Enter");
    const mine = talk.locator(".talk > li").last();
    await expect(mine).toContainText(", sent");
    await hold(page, "remove_lobby_message", "refuse").then(go => go());
    await button(mine, "Remove this message").tap();
    await rested(page); // the red button takes no tap for a moment
    await tap(button(mine, "Remove message"));
    await expect(mine.getByRole("alert")).toHaveText("Couldn’t reach ontheway. Try again.");
    await expect(button(mine, "Remove message")).toBeEnabled();
  });

  test("what you take back leaves no hole: the rest closes up, and what's over it stays", async ({ browser }) => {
    const { sb, walk, page, talk } = await asked(browser, { before: LONG.slice(0, 1) });
    await says(sb, walk, "Never mind", ANA);
    await says(sb, walk, "I’ll bring cannoli.");
    await wake(page);
    const mine = talk.locator(".talk > li", { hasText: "Never mind" });
    await button(mine, "Remove this message").tap();
    await expect(button(mine, "Remove message")).toBeVisible();
    await rested(page);
    await slowly(page, .2);
    const around = () => {
      const all = [...document.querySelectorAll(".talk > li")], top = words => all.find(li => li.textContent.includes(words)).getBoundingClientRect().top, asked = document.querySelector(".talk .confirm-step"), note = document.querySelector(".talk-removed");
      const feet = [...document.querySelectorAll(".talk .comment-foot")].filter(el => el.textContent.includes("Remove"));
      return { over: Math.round(top("Copp")), under: Math.round(top("cannoli") * 2) / 2, foot: feet.map(el => `${Math.round(el.getBoundingClientRect().height)} ${new Set([...el.children].map(child => Math.round(child.getBoundingClientRect().top / 20))).size}`)[0], note: note && +getComputedStyle(note).opacity, asked: asked && { opacity: +getComputedStyle(asked).opacity, room: Math.round(top("cannoli") - asked.getBoundingClientRect().bottom) } };
    };
    const seen = await frames(page, around, async () => { await tap(button(mine, "Remove message")); await expect(mine).toHaveCount(0); }, 1500), way = steps(seen.map(now => now.under));
    oneWay(way);
    expect(way[0] - way.at(-1)).toBeGreaterThan(40);
    expect(way.length).toBeGreaterThan(5);
    expect(steps(seen.map(now => now.over))).toHaveLength(1);
    const fades = seen.filter(now => now.asked).map(now => now.asked), notes = steps(seen.filter(now => now.note !== null).map(now => now.note));
    expect(steps(fades.map(asked => asked.opacity)).length, "the question fades").toBeGreaterThan(5);
    expect(Math.min(...fades.filter(asked => asked.opacity > .25).map(asked => asked.room)), "nothing passes through it while it can be read").toBeGreaterThan(8);
    expect(notes.length, "“Message removed” fades in").toBeGreaterThan(5);
    expect(Math.max(...seen.filter(now => now.asked?.opacity > .4).map(now => now.note ?? 0)), "once the old words are nearly gone").toBeLessThan(.2);
    const lines = seen.map(now => now.foot).filter(Boolean);
    expect(steps(lines), "the picture of what goes looks as it did").toHaveLength(1);
  });

  test("taken back, and the news of it comes before the answer: the question goes with the words", async ({ browser }) => {
    const { sb, walk, page, talk, flags } = await asked(browser);
    await says(sb, walk, "Never mind", ANA); await says(sb, walk, "I'll bring cannoli.");
    await wake(page);
    const mine = talk.locator(".talk > li:not([inert])", { hasText: "Never mind" });
    await button(mine, "Remove this message").tap();
    flags.lateAnswer = 2500; // done at once, but its answer is slow; asking again brings the news first
    await rested(page);
    await tap(button(mine, "Remove message"));
    await expect.poll(async () => (await sb.db.query("select removed from public.lobby_messages where author = $1", [ANA])).rows[0].removed).toBe(true);
    const seen = await frames(page, () => { const all = [...document.querySelectorAll(".talk > li:not([inert])")].at(-2); return `${Boolean(all.querySelector(".talk-removed"))} ${Boolean(all.querySelector(".confirm-step:not([inert])"))}`; }, async () => { await wake(page); await expect(talk.getByText("Message removed")).toBeVisible(); }, 3000);
    expect(steps(seen)).toEqual(["false true", "true false"]);
  });

  test("what never got sent fades where it stood when you take it back, and the words are yours again", async ({ browser }) => {
    const { page, talk, flags } = await asked(browser);
    flags.failWrites = true;
    await field(talk).fill("Lovely");
    await button(talk, "Send").tap();
    const mine = talk.locator(".talk > li:not([inert])", { hasText: "Lovely" });
    await expect(button(mine, "Take it back")).toBeVisible();
    await page.waitForTimeout(400);
    await slowly(page, .2);
    const seen = await frames(page, () => {
      const rows = [...document.querySelectorAll(".talk > li")], gone = rows.find(li => li.inert), idea = rows.find(li => li.textContent.includes("Copp"));
      return { over: Math.round(idea.getBoundingClientRect().top), gone: gone && { top: Math.round(gone.getBoundingClientRect().top), seen: +getComputedStyle(gone).opacity } };
    }, () => button(mine, "Take it back").tap(), 900), gone = seen.filter(now => now.gone).map(now => now.gone);
    await expect(field(talk)).toHaveValue("Lovely");
    expect(steps(gone.map(now => now.seen)).length, "it fades").toBeGreaterThan(5);
    expect(steps(gone.map(now => now.top)), "where it stood").toHaveLength(1);
    expect(steps(seen.map(now => now.over)), "what was said before stays").toHaveLength(1);
  });

  test("what's said about a place you picked is in sight, over the box you write in", async ({ browser }) => {
    const { page, talk } = await asked(browser, { before: LONG });
    await page.evaluate(() => { globalThis.routableMockScenario = "slow"; });
    await button(talk, "Suggest a place").tap();
    await talk.locator("input[type=search]").fill("Trinity Church");
    await talk.locator(".place-results button, .editor-add-list button", { hasText: "Mock Trinity Church" }).first().tap();
    const note = talk.locator(".talk-foot").getByRole("status");
    await expect(note).toHaveText(/^Looking up Mock Trinity Church…$/);
    await expect(talk.locator(".suggested")).toHaveCount(2, { timeout: 8000 });
    await expect(note).toHaveText("");
  });
});

test.describe("a comment on a friend's walk", () => {
  /** Ben's walk on its card in Ana's Feed, with so much said about it; `hers`: which of it is her own. `ask`: the card's button that says how much. */
  async function told(browser, lines, { hers = null, ...options } = {}) {
    const sb = await town(), id = await sb.share(BEN, { title: "Cannoli", area: "North End", stops: NORTH_END });
    for (let i = 1; i <= lines; i++) await sb.db.query("insert into public.share_comments (share_id, author, body, created_at) values ($1, $2, $3, now() + $4::int * interval '1 second' - interval '1 hour')",
      [hers].flat().includes(i) ? [id, ANA, "Never mind", i] : [id, BEN, `Line ${i} of what was said before.`, i]); // the server's own: nobody writes that fast
    const ana = await phone(browser, sb, ANA, options);
    await openFeed(ana.page);
    const walk = dialog(ana.page, "Cannoli");
    return { sb, id, walk, box: walk.getByLabel("Add a comment"), ask: button(ana.page, lines ? `${lines} ${lines === 1 ? "comment" : "comments"}` : "Comment"), ...ana };
  }
  /** The same walk opened by its picture and read down to the box you write in. */
  async function commented(browser, lines, options) {
    const ana = await told(browser, lines, options), { page, walk, box } = ana;
    await button(page, "Open Cannoli").click();
    await expect(walk.locator(".comments li")).toHaveCount(lines);
    await walk.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(run => run.finished)));
    await box.scrollIntoViewIfNeeded();
    return ana;
  }
  /** For `frames`: the box you write in, the last comment, the one over it, and what stands over them all. */
  const talk = () => {
    const page = document.querySelector("dialog.page-sheet[open]"), top = el => el ? Math.round(el.getBoundingClientRect().top * 2) / 2 : null, [last, over] = [...page.querySelectorAll(".comments li")].reverse();
    const lies = over && +getComputedStyle(last).opacity > .02 ? over.getBoundingClientRect().bottom - last.getBoundingClientRect().top : 0;
    return { form: top(page.querySelector(".comment-form")), last: top(last), over: top(over), head: top(page.querySelector(".share-talk h3")), text: last?.textContent ?? "", lies: Math.round(lies) };
  };

  const phones = { "": {}, " on a small phone": { viewport: { width: 320, height: 568 } }, " on a wide screen": { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false } };
  for (const [lines, where] of [[0, ""], [1, ""], [4, ""], [14, ""], [4, " on a small phone"], [4, " on a wide screen"]])
    test(`"${lines ? `${lines} comment${lines > 1 ? "s" : ""}` : "Comment"}" on its card opens the walk at them: they come under a heading that's at the top from the first frame${where}`, async ({ browser }) => {
      const { page, walk, ask } = await told(browser, lines, phones[where]), answer = await hold(page, "share_talk"), rows = walk.locator(".comments li");
      const seen = await frames(page, () => {
        const page = document.querySelector("dialog.page-sheet[open] .page-sheet-scroll"), head = page?.querySelector(".share-talk h3")?.getBoundingClientRect().top;
        return head == null ? null : Math.round(head - page.getBoundingClientRect().top);
      }, async () => {
        await ask.click();
        await expect(walk.getByText("Loading…")).toBeVisible();
        await page.waitForTimeout(400);
        answer();
        await expect(rows).toHaveCount(lines);
      }, 500);
      expect(steps(seen.filter(top => top != null))).toEqual([70]);
      await expect(walk.locator(".share-quick"), "nothing peeks out between the buttons at the top").not.toBeInViewport();
      if (lines) await expect(rows.first()).toBeInViewport({ ratio: 1 });
      if (lines < 5) await expect(walk.getByLabel("Add a comment")).toBeInViewport({ ratio: 1 });
    });

  test("from the page to walking it with the keyboard still up: the walk opens at its own place, not where the list was", async ({ browser }) => {
    const { page, walk, box } = await commented(browser, 4), keys = await keyboard(page);
    await page.evaluate(() => scrollTo({ top: 700, behavior: "instant" })); // the list under it all, as she left it
    await box.tap();
    await keys.up();
    const go = button(walk, "Walk this");
    await go.scrollIntoViewIfNeeded();
    await tap(go);
    await expect(page.getByLabel("Walk name")).toBeVisible();
    await still(page);
    const opens = await scrolled(page);
    expect(opens).toBeLessThan(500);
    await keys.down();
    expect(await scrolled(page)).toBe(opens);
  });

  test("the walk opens at its comments with the way back in sight, and its frame never moves", async ({ browser }) => {
    const { page, walk, ask } = await told(browser, 8);
    await ask.click();
    await expect(walk.locator(".comments li")).toHaveCount(8);
    await expect(button(walk, "Close Cannoli")).toBeInViewport({ ratio: 1 });
    expect(await walk.evaluate(el => { el.scrollTop = 200; const moved = el.scrollTop; el.scrollTop = 0; return moved; }), "a frame can't be scrolled").toBe(0);
    await button(walk, "Close Cannoli").tap();
    await expect(walk).toHaveCount(0);
  });

  test("the box you write in stays under your thumb, and your words rise over it", async ({ browser }) => {
    const { page, walk, box } = await commented(browser, 8), answer = await hold(page, "share_comments");
    await box.fill("Lovely");
    await slowly(page, .2);
    const seen = await frames(page, talk, () => button(walk, "Send").tap(), 1500), mine = seen.filter(now => now.text.includes("Lovely"));
    await expect(box).toHaveValue("");
    await expect(walk.locator(".comments li").last()).toContainText("Sending…");
    expect(steps(seen.map(now => Math.round(now.form)))).toHaveLength(1);
    const way = steps(mine.map(now => now.last)), others = steps([seen[0].last, ...mine.map(now => now.over)]), head = steps(seen.map(now => now.head));
    for (const run of [way, others, head]) { oneWay(run); expect(run.length, "it glides").toBeGreaterThan(5); }
    expect(way[0] - way.at(-1)).toBeGreaterThanOrEqual(5);
    expect(others[0] - others.at(-1), "the others make room").toBeGreaterThan(40);
    expect(Math.max(...mine.map(now => now.lies)), "your words never lie on what was said before").toBeLessThanOrEqual(0);
    answer();
    const sent = await frames(page, talk, () => expect(walk.locator(".comments li").last()).toContainText("Delete"), 500);
    expect(steps(sent.map(now => `${now.form} ${now.last}`)), "arriving moves nothing").toHaveLength(1);
  });

  test("where the page can't scroll, the box makes room", async ({ browser }) => {
    const { page, walk, box } = await commented(browser, 1, { viewport: { width: 390, height: 1500 } });
    await box.fill("Lovely");
    await slowly(page, .2);
    const way = steps((await frames(page, talk, () => button(walk, "Send").tap(), 1500)).map(now => now.form));
    oneWay(way);
    expect(way.at(-1) - way[0]).toBeGreaterThan(40);
    expect(way.length).toBeGreaterThan(5);
  });

  test("with less motion your words are simply there", async ({ browser }) => {
    const { page, walk, box } = await commented(browser, 8, { reducedMotion: "reduce" });
    await box.fill("Lovely");
    await slowly(page, .2);
    const seen = await frames(page, talk, () => button(walk, "Send").tap(), 900);
    expect(steps(seen.filter(now => now.text.includes("Lovely")).map(now => Math.round(now.last)))).toHaveLength(1);
    expect(steps(seen.map(now => Math.round(now.form)))).toHaveLength(1);
  });

  for (const [where, lines] of [["in the middle", 14], ["at the page's end", 4]]) test(`a comment you delete leaves no hole: the rest closes up, ${where}`, async ({ browser }) => {
    const { page, walk } = await commented(browser, lines, { hers: 3 });
    const mine = walk.locator(".comments li", { hasText: "Never mind" });
    await button(mine, "Delete").tap();
    await bring(button(mine, "Delete comment"));
    await rested(page);
    await slowly(page, .2);
    const around = () => {
      const all = [...document.querySelectorAll(".comments li")], top = words => Math.round(all.find(li => li.textContent.includes(words)).getBoundingClientRect().top * 2) / 2, gone = all.find(li => li.inert);
      return { over: top("Line 2 "), under: top("Line 4 "), gone: gone && { from: Math.round(gone.getBoundingClientRect().top - top("Line 2 ")), room: Math.round(top("Line 4 ") - gone.getBoundingClientRect().bottom), opacity: +getComputedStyle(gone).opacity } };
    };
    const seen = await frames(page, around, async () => { await tap(button(mine, "Delete comment")); await expect(mine).toHaveCount(0); }, 1500), end = lines === 4;
    const fades = seen.filter(now => now.gone).map(now => now.gone);
    oneWay(steps(fades.map(gone => gone.opacity)), .01);
    expect(steps(fades.map(gone => gone.opacity)).length, "it fades").toBeGreaterThan(5);
    expect(Math.max(...fades.map(gone => gone.from)) - Math.min(...fades.map(gone => gone.from)), "where it was").toBeLessThanOrEqual(1);
    expect(Math.min(...fades.filter(gone => gone.opacity > .25).map(gone => gone.room)), "nothing passes through it while it can be read").toBeGreaterThan(8);
    const comes = steps(seen.map(now => end ? now.over : now.under)), stays = seen.map(now => end ? now.under : now.over);
    oneWay(comes);
    expect(Math.abs(comes[0] - comes.at(-1))).toBeGreaterThan(40);
    expect(comes.length).toBeGreaterThan(5);
    expect(Math.max(...stays) - Math.min(...stays), "the other side stays").toBeLessThanOrEqual(1);
  });

  test("with less motion a deleted comment is simply gone", async ({ browser }) => {
    const { page, walk } = await commented(browser, 14, { hers: 3, reducedMotion: "reduce" }), mine = walk.locator(".comments li", { hasText: "Never mind" });
    await button(mine, "Delete").tap();
    await bring(button(mine, "Delete comment"));
    await rested(page);
    await slowly(page, .2);
    const seen = await frames(page, () => { const all = [...document.querySelectorAll(".comments li")]; return `${all.length} ${Math.round(all.find(li => li.textContent.includes("Line 4 ")).getBoundingClientRect().top)}`; }, () => tap(button(mine, "Delete comment")), 900);
    expect(steps(seen)).toHaveLength(2);
  });

  test("what you delete with a keyboard hands the focus to the comment beside it", async ({ browser }) => {
    const { page, walk } = await commented(browser, 2, { hers: 1 });
    const gone = async (words, then) => {
      await button(walk.locator(".comments li", { hasText: words }), "Delete").focus();
      await page.keyboard.press("Enter");
      await button(walk, "Delete comment").focus();
      await page.keyboard.press("Enter");
      await expect(then).toBeFocused();
    };
    await gone("Never mind", walk.locator(".comments li", { hasText: "Line 2" }).getByRole("button").first());
    await walk.getByLabel("Add a comment").fill("Mine");
    await button(walk, "Send").tap();
    await expect(button(walk.locator(".comments li", { hasText: "Mine" }), "Delete")).toBeVisible();
    await gone("Mine", walk.locator(".comments li", { hasText: "Line 2" }).getByRole("button").first());
  });

  test("Delete comment tapped twice: it goes, and nothing says it didn't", async ({ browser }) => {
    const { page, walk, log } = await commented(browser, 3, { hers: 2 }), answers = [], reads = () => calls(log, "share_talk").length, before = reads();
    await page.route(to("share_comments"), async route => { await new Promise(done => answers.push(done)); return route.fallback(); });
    await button(walk, "Delete").tap();
    await bring(button(walk, "Delete comment"));
    await rested(page);
    for (let i = 0; i < 2; i++) await tap(button(walk, "Delete comment"));
    await expect.poll(() => answers.length).toBe(2);
    for (const [i, answer] of answers.entries()) { // one after the other, as a slow network brings them
      answer();
      await expect.poll(reads).toBe(before + i + 1);
      await expect(walk.locator(".comments li")).toHaveCount(2);
    }
    await expect(walk.getByRole("alert")).toHaveCount(0);
  });

  test("a question you opened meanwhile stays open", async ({ browser }) => {
    const { page, walk } = await commented(browser, 4, { hers: [1, 3] }), answer = await hold(page, "share_comments", "answer", "DELETE"), [first, second] = [0, 1].map(i => walk.locator(".comments li", { hasText: "Never mind" }).nth(i));
    await button(first, "Delete").tap();
    await rested(page);
    await tap(button(first, "Delete comment"));
    await button(second, "Delete").tap();
    answer();
    await expect(walk.locator(".comments li")).toHaveCount(3);
    await expect(button(walk, "Delete comment")).toBeVisible();
  });

  test("closed while a comment is still being deleted: the Feed counts what's left", async ({ browser }) => {
    const { page, walk } = await commented(browser, 3, { hers: 2 }), answer = await hold(page, "share_comments", "answer", "DELETE");
    await button(walk, "Delete").tap();
    await rested(page);
    await tap(button(walk, "Delete comment"));
    await button(walk, "Close Cannoli").tap();
    await expect(walk).toHaveCount(0);
    answer();
    await expect(button(page, "2 comments")).toBeVisible();
  });

  test("the only comment gone, the focus goes to the heading", async ({ browser }) => {
    const { page, walk } = await commented(browser, 1, { hers: 1 });
    await button(walk, "Delete").focus();
    await page.keyboard.press("Enter");
    await button(walk, "Delete comment").focus();
    await page.keyboard.press("Enter");
    await expect(walk.getByRole("heading", { name: "Comments" })).toBeFocused();
  });

  test("what the others said meanwhile is simply there, and doesn't push the box away", async ({ browser }) => {
    const { sb, id, page, walk, box } = await commented(browser, 8);
    await box.fill("Lovely");
    await sb.as(BEN, "insert into public.share_comments (share_id, body) values ($1, 'One more thing.')", [id]);
    const seen = await frames(page, talk, async () => { await button(walk, "Send").tap(); await expect(walk.locator(".comments li")).toHaveCount(10); }, 500);
    expect(steps(seen.map(now => Math.round(now.form)))).toHaveLength(1);
    expect(await walk.locator(".comments li", { hasText: "One more thing." }).evaluate(el => el.getAnimations().length)).toBe(0);
  });
});

test("while you type, what you write in stands over an iPhone's keyboard, and the walk under the page stays where it was", async ({ browser }) => {
  const { page, talk } = await asked(browser), keys = await keyboard(page), was = await scrolled(page), under = await keys.under();
  expect(under).toBeGreaterThan(CITY ? 20 : 100); // with what the walk comes to written over it, the conversation's button is further down, and so are we
  for (const high of [330, 330, 260]) { // the same one again, and one that's lower than the last: another language, no words over the keys
    await field(talk).tap();
    expect(await keys.up(high)).toBe("lifted");
    expect(await keys.under(), "nothing of the walk shows under the page's edge").toBeLessThan(1);
    expect(await talk.evaluate(el => getComputedStyle(el).backgroundColor), "what shows there is the page's own ground").toBe(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor));
    await keys.down();
    expect(await scrolled(page) - was, "as the keys go down the page goes with them").toBeLessThanOrEqual(41);
    await expect.poll(keys.under).toBe(under);
    expect(await scrolled(page)).toBe(was);
  }
});
test("closed while the keyboard is still up, the page gives way to the walk as you left it", async ({ browser }) => {
  const { page, talk } = await asked(browser), keys = await keyboard(page), was = await scrolled(page), under = await keys.under();
  await field(talk).tap();
  await keys.up();
  const seen = await frames(page, () => { const page = document.querySelector("dialog.walk-talk"); return { shows: page ? Number(getComputedStyle(page).opacity) : 0, at: scrollY }; }, () => page.goBack(), 600);
  expect(seen.filter(({ shows }) => shows < 1).length).toBeGreaterThan(3);
  expect(steps(seen.map(({ at }) => at))).toEqual([was]);
  await keys.down();
  await page.touchscreen.tap(195, 30);
  expect([await scrolled(page), await keys.under()], "a finger finds a page it can scroll").toEqual([was, under]);
});

test("the walk's stops don't make an entrance of their own when the conversation opens", async ({ browser }) => {
  const sb = await town(); await planned(sb);
  const { page } = await phone(browser, sb, ANA);
  await seeWalks(page);
  await page.locator(".with-friends-open").first().click();
  await page.evaluate(() => document.addEventListener("click", () => requestAnimationFrame(() => requestAnimationFrame(() => {
    window.__moves = [...document.querySelectorAll(".talk-plan li")].flatMap(li => li.getAnimations()).length;
  })), { once: true, capture: true }));
  await page.locator(".talk-open").click();
  await expect(dialog(page, "Saturday in the North End")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__moves)).toBe(0);
});

for (const colorScheme of ["light", "dark"])
  test(`waiting, and the reason why not, at 320 px, ${colorScheme}: no WCAG A/AA violations, nothing cut off`, async ({ browser }) => {
    const { page, talk, card } = await asked(browser, { colorScheme, reducedMotion: "reduce", viewport: { width: 320, height: 568 } }), answer = await hold(page, DECIDE, "refuse");
    const check = async () => {
      await page.waitForTimeout(300);
      const { violations } = await new AxeBuilder({ page }).include("dialog.walk-talk").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      expect(await talk.evaluate(el => [...el.querySelectorAll("button, p, small, strong")].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.className || e.tagName))).toEqual([]);
    };
    await button(card, ADD).tap();
    await check();
    answer();
    await expect(card.getByRole("alert")).toBeVisible();
    await check();
  });
