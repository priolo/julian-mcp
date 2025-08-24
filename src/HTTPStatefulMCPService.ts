import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { HttpRouterServiceBase } from "@priolo/julian/dist/services/http-router/HttpRouterServiceBase.js";
import { randomUUID } from "crypto";
import { Request, Response } from 'express';
import z from "zod";
import { jsonSchemaToZod } from "json-schema-to-zod";
import { HTTPMCPAction, IHTTPMPCActions, ToolSchema } from "./types.js";



export type HTTPStatefulMCPConf = Partial<HTTPStatefulMCPService['stateDefault']>

/**
 * 
 */
export class HTTPStatefulMCPService extends HttpRouterServiceBase {

	get stateDefault() {
		return {
			...super.stateDefault,
			name: "http-stateful-mcp",
			tools: <ToolSchema[]>[],
			path: "/mcp",
		}
	}

	get executablesMap(): any {
		return <IHTTPMPCActions>{
			...super.executablesMap,
			[HTTPMCPAction.ADD_TOOL]: async (tool) => await this.addTool(tool),
		}
	}

	private server: McpServer | null = null

	// Map to store transports by session ID
	static transports: { [sessionId: string]: StreamableHTTPServerTransport } = {};


	protected async onInit(): Promise<void> {
		await super.onInit()




// this.log("HTTPStatefulMCPService.onInit", "INIT");
// debugger









		// Initialize the server only once
		this.server = new McpServer(
			{
				name: "demo-server",
				version: "1.0.0",
			},
			{
				capabilities: {
					tools: {}
				}
			}
		)

		for (const tool of this.state.tools) {
			this.addTool(tool)
		}


		this.router.post("/", async (req: Request, res: Response) => {

			// Check for existing session ID
			const sessionId = req.headers['mcp-session-id'] as string | undefined;
			let transport: StreamableHTTPServerTransport;

			if (sessionId && HTTPStatefulMCPService.transports[sessionId]) {
				// Reuse existing transport
				transport = HTTPStatefulMCPService.transports[sessionId];
			} else if (!sessionId && isInitializeRequest(req.body)) {
				// New initialization request
				transport = new StreamableHTTPServerTransport({
					sessionIdGenerator: () => randomUUID(),
					onsessioninitialized: (sessionId) => {
						// Store the transport by session ID
						HTTPStatefulMCPService.transports[sessionId] = transport;
					},
					// DNS rebinding protection is disabled by default for backwards compatibility. If you are running this server
					// locally, make sure to set:
					// enableDnsRebindingProtection: true,
					// allowedHosts: ['127.0.0.1'],
				});

				// Clean up transport when closed
				transport.onclose = () => {
					if (transport.sessionId) {
						delete HTTPStatefulMCPService.transports[transport.sessionId];
					}
				};

				// Use the existing server instance with registered tools
				// Connect to the MCP server
				await this.server!.connect(transport);
			} else {
				// Invalid request
				res.status(400).json({
					jsonrpc: '2.0',
					error: {
						code: -32000,
						message: 'Bad Request: No valid session ID provided',
					},
					id: null,
				});
				return;
			}

			// Handle the request
			await transport.handleRequest(req, res, req.body);
		})

		// Reusable handler for GET and DELETE requests
		const handleSessionRequest = async (req: Request, res: Response) => {
			const sessionId = req.headers['mcp-session-id'] as string | undefined;
			if (!sessionId || !HTTPStatefulMCPService.transports[sessionId]) {
				res.status(400).send('Invalid or missing session ID');
				return;
			}
			const transport = HTTPStatefulMCPService.transports[sessionId];
			await transport.handleRequest(req, res);
		};

		// Handle GET requests for server-to-client notifications via SSE
		this.router.get("/", handleSessionRequest);

		// Handle DELETE requests for session termination
		this.router.delete("/", handleSessionRequest);
	}

	async addTool(tool: ToolSchema): Promise<void> {

		let zodCodeString = jsonSchemaToZod(tool.config?.inputSchema);
		if (zodCodeString.startsWith('z.object(')) zodCodeString = zodCodeString.slice(9, -1)
		let zodSchema = Function('z', `return ${zodCodeString}`)(z);

		// Register a tool with a more complex schema and description
		this.server.registerTool(
			tool.name,
			{
				title: tool.config.title,
				description: tool.config.description,
				inputSchema: zodSchema as any,
			},
			tool.execute,
		);

	}

}

