import { surface } from "./iso";
import { Block, Fill, Lines, Tray } from "./parts";

/** Heights of the three sheets: flow, wireframe, finished screen. */
const SHEETS = [20, 66, 112] as const;

/** Three sheets: the flow, the wireframe, the finished screen, lined up over each other. */
export function Design() {
  const corners = [[-61, 61], [61, 61], [61, -61]] as const;
  const [low, middle, high] = SHEETS;
  const flow = surface("top", [-64, -64, low]);
  const wire = surface("top", [-64, -64, middle]);
  const screen = surface("top", [-64, -64, high]);
  return (
    <>
      <Tray />
      <Block at={[-64, -64, low]} size={[128, 128]} depth={5} r={9} />
      <Lines d={[flow.rect(84, 14, 30, 18, 4), flow.rect(84, 92, 30, 18, 4), flow.rect(14, 92, 30, 18, 4), flow.line([99, 32], [99, 92]), flow.line([84, 101], [44, 101])]} />
      <Block at={[-64, -64, middle]} size={[128, 128]} depth={5} r={9} />
      <Lines d={[wire.rect(12, 84, 48, 32, 4), wire.line([12, 84], [60, 116]), wire.line([60, 84], [12, 116]), wire.rect(70, 84, 46, 9, 3), wire.rect(70, 99, 34, 9, 3), wire.rect(94, 14, 22, 58, 4)]} />
      <Block at={[-64, -64, high]} size={[128, 128]} depth={5} r={9} />
      <Fill tone="soft" d={[screen.rect(10, 26, 108, 46, 5)]} />
      <Lines d={[screen.line([0, 16], [128, 16]), screen.circle(9, 8, 2.4), screen.circle(17, 8, 2.4), screen.rect(10, 26, 108, 46, 5), screen.rect(10, 82, 30, 34, 4), screen.rect(49, 82, 30, 34, 4)]} />
      <Fill tone="ink" d={[screen.rect(20, 36, 52, 6, 3), screen.rect(20, 47, 36, 6, 3)]} />
      <Fill tone="hot" d={[screen.rect(88, 82, 30, 34, 4), screen.rect(20, 58, 26, 8, 4)]} />
      <Lines kind="dash" d={corners.flatMap(([x, y]) => [high, middle].map((z) => surface("left", [x, y, z - 5]).line([0, 0], [0, 41])))} />
    </>
  );
}

const RACK = [28, 58, 88];

/** A stack of servers with a steady heartbeat behind it. */
export function Support() {
  const monitor = surface("left", [-10, -60, 124]);
  return (
    <>
      <Tray />
      <Block plane="left" at={[-10, -60, 124]} size={[88, 62]} depth={7} r={9} tone="hot" />
      <Lines kind="on-hot" d={[monitor.line([10, 34], [26, 34], [33, 18], [43, 48], [51, 28], [56, 34], [78, 34])]} />
      <Lines kind="dash" d={[surface("left", [34, -60, 62]).line([0, 0], [0, 62])]} />
      {RACK.map((z) => {
        const front = surface("left", [-68, 58, z]);
        const side = surface("right", [40, 58, z]);
        return (
          <g key={z}>
            <Block at={[-68, -34, z]} size={[108, 92]} depth={26} r={2} />
            <Lines d={[front.circle(12, 13, 3.4), front.circle(24, 13, 3.4), front.line([42, 9], [96, 9]), front.line([42, 13], [96, 13]), front.line([42, 17], [96, 17]), side.line([12, 13], [48, 13])]} />
            <Fill tone="hot" d={[front.circle(12, 13, 3.4)]} />
          </g>
        );
      })}
      <Lines kind="faint" d={[surface("top", [-68, -34, 88]).rect(10, 10, 88, 72, 5)]} />
    </>
  );
}

const STEPS = [14, 30, 50, 76];

/** A results page with one listing on top, and the climb that follows it. */
export function Growth() {
  const results = surface("left", [-76, -44, 118]);
  return (
    <>
      <Tray />
      <Block plane="left" at={[-76, -44, 118]} size={[152, 114]} depth={8} r={9} />
      <Lines d={[results.rect(12, 12, 104, 15, 7.5), results.circle(23, 19, 3.4), results.line([25.5, 21.5], [28.5, 24.5]), results.line([36, 19.5], [76, 19.5])]} />
      <Fill tone="hot" d={[results.rect(12, 36, 104, 22, 5)]} />
      <Lines kind="on-hot" d={[results.line([20, 43], [74, 43]), results.line([20, 50], [98, 50])]} />
      <Lines kind="faint" d={[results.line([12, 68], [58, 68]), results.line([12, 75], [90, 75]), results.line([12, 88], [50, 88]), results.line([12, 95], [82, 95])]} />
      {STEPS.map((height, index) => (
        <Block key={height} at={[-70 + index * 36, 16, height]} size={[36, 40]} depth={height} r={0} tone={index === STEPS.length - 1 ? "hot" : "plain"} />
      ))}
    </>
  );
}

const CLAUSES = [34, 52, 70, 88];

/** A signed agreement: every clause ticked, the signature at the bottom. */
export function Contract() {
  const sheet = surface("left", [-52, -20, 146]);
  const copy = surface("top", [-20, 22, 6]);
  return (
    <>
      <Tray />
      <Block plane="left" at={[-36, -44, 142]} size={[104, 134]} depth={3} r={6} />
      <Block plane="left" at={[-52, -20, 146]} size={[104, 142]} depth={4} r={6} />
      <Fill tone="ink" d={[sheet.rect(14, 14, 50, 7, 3)]} />
      <Lines d={CLAUSES.flatMap((v) => [sheet.rect(14, v - 5, 10, 10, 2.5), sheet.line([32, v - 2], [88, v - 2]), sheet.line([32, v + 4], [74, v + 4])])} />
      <Lines kind="ink" d={CLAUSES.map((v) => sheet.line([16.5, v], [18.8, v + 2.4], [22, v - 2.6]))} />
      <Fill tone="hot" d={[sheet.circle(80, 118, 11)]} />
      <Lines kind="ink" d={[sheet.line([14, 122], [20, 112], [24, 124], [30, 114], [36, 122], [46, 118])]} />
      <Lines kind="faint" d={[sheet.line([14, 128], [54, 128])]} />
      <Block at={[-20, 22, 6]} size={[84, 46]} depth={6} r={5} tone="hot" />
      <Lines kind="on-hot" d={[copy.line([10, 13], [54, 13]), copy.line([10, 23], [70, 23]), copy.line([10, 33], [40, 33])]} />
    </>
  );
}
