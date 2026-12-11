/**
 * DeskRefit sends no product analytics.
 *
 * Call sites inherited from the upstream base keep this interface; every
 * method does nothing and there is no network client behind it.
 */
const ignore = (..._args: unknown[]): void => {};

const analytics = Object.freeze({
	capture: ignore,
	identify: ignore,
	alias: ignore,
	opt_in_capturing: ignore,
	opt_out_capturing: ignore,
	people: Object.freeze({ set: ignore }),
});

export default analytics;
