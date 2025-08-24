import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { HttpRouterServiceBase } from "@priolo/julian/dist/services/http-router/HttpRouterServiceBase.js";
import { Request, Response } from 'express';
import z from "zod";


export type HTTPStatelessMCPConf = Partial<HTTPStatelessMCPService['stateDefault']>

/**
 * 
 */
export class HTTPStatelessMCPService extends HttpRouterServiceBase {

	get stateDefault() {
		return {
			...super.stateDefault,
			name: "http-stateless-mcp",
		}
	}

	/**
	 * in stateless mode we create a new server instance for each request
	 * to ensure complete isolation. A single instance would cause request ID collisions
	 * when multiple clients connect concurrently.
	 * @returns 
	 */
	private getSerever(): McpServer {

		const server = new McpServer(
			{
				name: "demo-server",
				version: "1.0.0",
			},
			{ capabilities: { tools: {} } }
		)

		// Registra uno strumento di esempio: somma due numeri
		// this.server.tool(
		// 	'sum',
		// 	{ a: z.number(), b: z.number() },
		// 	async ({ a, b }) => {
		// 		return {
		// 			content: [
		// 				{ type: 'text', text: String(a + b) }
		// 			]
		// 		}
		// 	}
		// )

		// Register a tool with a more complex schema and description
		server.registerTool(
			"sum",
			{
				title: "Tool Somma",
				description: "Esegue la somma di due numeri",
				inputSchema: { a: z.number(), b: z.number() },
			},
			async (args: { a: number, b: number }, extra: any) => {
				return {
					content: [
						{
							type: "text" as const,
							text: String(args.a + args.b)
						}
					]
				}
			}
		)

		return server
	}

	protected async onInit(): Promise<void> {
		await super.onInit()

		this.router.post('/mcp', async (req: Request, res: Response) => {
			// In stateless mode, create a new instance of transport and server for each request
			// to ensure complete isolation. A single instance would cause request ID collisions
			// when multiple clients connect concurrently.

			try {

				const server = this.getSerever()
				const transport: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({
					sessionIdGenerator: undefined,
					enableJsonResponse: true,
				});

				res.on('close', () => {
					console.log('Request closed');
					transport.close();
				});
				await server!.connect(transport);
				await transport.handleRequest(req, res, req.body);

			} catch (error) {

				console.error('Error handling MCP request:', error);
				if (!res.headersSent) {
					res.status(500).json({
						jsonrpc: '2.0',
						error: {
							code: -32603,
							message: 'Internal server error',
						},
						id: null,
					});
				}
			}






		});

		// SSE notifications not supported in stateless mode
		this.router.get('/mcp', async (req: Request, res: Response) => {
			console.log('Received GET MCP request');
			res.writeHead(405).end(JSON.stringify({
				jsonrpc: "2.0",
				error: {
					code: -32000,
					message: "Method not allowed."
				},
				id: null
			}));
		});

		// Session termination not needed in stateless mode
		this.router.delete('/mcp', async (req: Request, res: Response) => {
			console.log('Received DELETE MCP request');
			res.writeHead(405).end(JSON.stringify({
				jsonrpc: "2.0",
				error: {
					code: -32000,
					message: "Method not allowed."
				},
				id: null
			}));
		});

	}



}

