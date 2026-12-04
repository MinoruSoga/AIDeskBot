/**
 * How to start the MCP server that lives in this repository. The user pastes
 * it into another tool themselves: AIDeskBot never edits that tool's files and
 * never points it at a published package.
 */
export const LOCAL_MCP_SERVER = {
	command: "node",
	args: ["/path/to/AIDeskBot/packages/screenpipe-mcp/dist/index.js"],
};
