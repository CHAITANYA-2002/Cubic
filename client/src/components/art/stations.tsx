import { surface } from "./iso";
import { Block, Disc, Fill, Lines, Tray } from "./parts";

/** A browser window, the same page on a phone, and the enquiry form in front of them. */
export function Website() {
  const page = surface("left", [-76, -30, 112]);
  const phone = surface("left", [30, 40, 72]);
  const form = surface("top", [-74, 14, 5]);
  return (
    <>
      <Tray />
      <Block plane="left" at={[-76, -30, 112]} size={[152, 110]} depth={8} r={9} />
      <Lines d={[page.line([0, 16], [152, 16]), page.circle(10, 8, 2.4), page.circle(18, 8, 2.4), page.circle(26, 8, 2.4), page.rect(38, 4, 76, 8, 4)]} />
      <Fill tone="ink" d={[page.rect(12, 29, 64, 7, 3), page.rect(12, 41, 48, 7, 3)]} />
      <Lines kind="faint" d={[page.line([12, 58], [74, 58]), page.line([12, 65], [66, 65]), page.line([12, 72], [70, 72])]} />
      <Fill tone="hot" d={[page.rect(12, 82, 42, 14, 7)]} />
      <Fill tone="soft" d={[page.rect(90, 28, 50, 68, 5)]} />
      <Lines d={[page.rect(90, 28, 50, 68, 5), page.circle(126, 43, 6), page.line([90, 82], [106, 62], [118, 76], [126, 68], [140, 82])]} />
      <Block at={[-74, 14, 5]} size={[78, 58]} depth={5} r={6} />
      <Lines d={[form.rect(8, 9, 62, 10, 3), form.rect(8, 24, 62, 10, 3)]} />
      <Fill tone="hot" d={[form.rect(8, 40, 32, 11, 5)]} />
      <Block plane="left" at={[30, 40, 72]} size={[38, 72]} depth={6} r={8} />
      <Lines d={[phone.line([14, 6], [24, 6]), phone.rect(6, 12, 26, 20, 3)]} />
      <Lines kind="faint" d={[phone.line([6, 39], [30, 39]), phone.line([6, 45], [26, 45])]} />
      <Fill tone="hot" d={[phone.rect(6, 53, 26, 10, 5)]} />
    </>
  );
}

const PINS = [-32, -16, 0, 16, 32];

/** A processor with a lit core, a question arriving and an answer going out. */
export function Agent() {
  const floor = surface("top", [0, 0, 0]);
  const core = surface("top", [0, 0, 52]);
  const ask = surface("right", [-66, 78, 96]);
  const reply = surface("left", [6, -66, 112]);
  return (
    <>
      <Tray />
      <Block plane="right" at={[-66, 78, 96]} size={[68, 42]} depth={6} r={9} />
      <Lines d={[ask.line([12, 13], [54, 13]), ask.line([12, 21], [46, 21]), ask.line([12, 29], [30, 29])]} />
      <Block plane="left" at={[6, -66, 112]} size={[70, 42]} depth={6} r={9} tone="hot" />
      <Lines kind="on-hot" d={[reply.line([12, 13], [58, 13]), reply.line([12, 21], [50, 21]), reply.line([12, 29], [36, 29])]} />
      <Lines d={PINS.flatMap((p) => [floor.line([p, 46], [p, 62]), floor.line([46, p], [62, p]), floor.line([p, -46], [p, -62]), floor.line([-46, p], [-62, p])])} />
      <Lines d={PINS.flatMap((p) => [floor.circle(p, 64, 2), floor.circle(64, p, 2)])} />
      <Block at={[-48, -48, 12]} size={[96, 96]} depth={12} r={9} />
      <Lines kind="faint" d={[surface("top", [-48, -48, 12]).rect(8, 8, 80, 80, 6)]} />
      <Block at={[-29, -29, 52]} size={[58, 58]} depth={40} r={8} tone="hot" />
      <Lines kind="on-hot" d={[core.shape([0, -18], [4, -4], [18, 0], [4, 4], [0, 18], [-4, 4], [-18, 0], [-4, -4])]} />
    </>
  );
}

const CARD = { w: 42, d: 32 };
/** [column, row] of each resting card. */
const CARDS = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [2, 0]] as const;
const COLUMN_X = [-76, -25, 26] as const;

/** The team's board: enquiries move across it, one is being picked up now. */
export function Board() {
  const lifted = surface("top", [22, 14, 42]);
  return (
    <>
      <Tray />
      {COLUMN_X.map((x) => {
        const column = surface("top", [x, -76, 0]);
        return <Lines key={x} kind="faint" d={[column.rect(0, 0, 50, 152, 7), column.line([8, 9], [30, 9])]} />;
      })}
      {CARDS.map(([column, row]) => {
        const at = [COLUMN_X[column] + 4, -60 + row * (CARD.d + 9), 6] as const;
        const card = surface("top", at);
        return (
          <g key={`${column}-${row}`}>
            <Block at={at} size={[CARD.w, CARD.d]} depth={6} r={5} />
            <Lines d={[card.circle(9, 23, 3.6), card.line([18, 23], [32, 23])]} />
            <Fill tone="ink" d={[card.rect(6, 7, 27, 4, 2)]} />
          </g>
        );
      })}
      <Lines kind="dash" d={[surface("top", [30, -19, 0]).rect(0, 0, CARD.w, CARD.d, 5), surface("top", [22, 14, 0]).rect(0, 0, 54, 42, 6)]} />
      <Block at={[22, 14, 42]} size={[54, 42]} depth={7} r={6} tone="hot" />
      <Lines kind="on-hot" d={[lifted.line([9, 12], [42, 12]), lifted.line([9, 20], [32, 20]), lifted.circle(13, 31, 4), lifted.line([23, 31], [40, 31])]} />
    </>
  );
}

const BARS = [20, 34, 28, 50, 74];

/** The owner's view: a chart on the wall and the numbers standing in front of it. */
export function Dashboard() {
  const wall = surface("left", [-76, -44, 116]);
  return (
    <>
      <Tray />
      <Block plane="left" at={[-76, -44, 116]} size={[152, 112]} depth={8} r={9} />
      <Lines kind="faint" d={[30, 48, 66].map((v) => wall.line([12, v], [96, v]))} />
      <Fill tone="ink" d={[wall.rect(12, 12, 40, 6, 3)]} />
      <Lines kind="ink" d={[wall.line([12, 62], [30, 52], [46, 57], [64, 38], [80, 42], [96, 26])]} />
      <Lines d={[wall.circle(124, 44, 17), wall.circle(124, 44, 9), wall.line([124, 35], [124, 27]), wall.line([132, 48], [139, 53]), wall.line([108, 74], [140, 74]), wall.line([108, 82], [130, 82])]} />
      {BARS.map((height, index) => (
        <Block key={height} at={[-74 + index * 31, 22, height]} size={[22, 22]} depth={height} r={0} tone={index === BARS.length - 1 ? "hot" : "plain"} />
      ))}
      <Lines kind="faint" d={[surface("top", [-76, 58, 0]).line([0, 0], [150, 0])]} />
    </>
  );
}

/** One database under everything: three stacked discs. */
export function Database() {
  return (
    <>
      {[16, 34, 52].map((z, index) => <Disc key={z} at={[0, 0, z]} r={36} depth={15} tone={index === 2 ? "hot" : "plain"} />)}
      <Lines kind="on-hot" d={[surface("top", [0, 0, 52]).circle(0, 0, 24)]} />
    </>
  );
}
