// @ts-nocheck
/* Temporary: tells where the time goes. */
export default class {
  tests = [];
  onTestEnd(test, result) {
    const name = `${test.parent.project().name} ${test.title}`;
    this.tests.push({ name, ms: result.duration, status: result.status, steps: result.steps });
  }
  onEnd() {
    const say = (title, lines) => console.log(`::notice title=${title}::${lines.join('%0A')}`);
    const slowest = [...this.tests].sort((a, b) => b.ms - a.ms);
    say('Slowest', slowest.slice(0, 15).map(({ name, ms, status }) => `${ms} ${status} ${name}`));
    const folders = slowest.filter(({ name }) => name.includes('loads everything in a folder'));
    const sets = ({ steps }) => steps.filter(({ title }) => title === 'Set input files').map(({ duration }) => duration);
    say('Folders', folders.map((test) => `${test.ms} ${test.status} set: ${sets(test).join(', ')}`));
  }
}
