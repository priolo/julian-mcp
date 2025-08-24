
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Bus, RootService } from "@priolo/julian";
import { HTTPStatefulMCPService } from "./HTTPStatefulMCPService.js";
import { HTTPMCPAction } from "./types.js";


describe("MCP ROUTE SERVICE", () => {

	let PORT = 5001
	let root: RootService

	beforeAll(async () => {

		root = await RootService.Start([
			{
				class: "http",
				port: PORT,
				children: [
					{
						class: HTTPStatefulMCPService,
						tools: [
							{
								name: "sum",
								config: {
									title: "Tool Somma",
									description: "Esegue la somma di due numeri",
									inputSchema: {
										type: "object",
										properties: {
											a: { type: "number" },
											b: { type: "number" }
										},
										required: ["a", "b"]
									}
								},
								execute: async (args: { a: number, b: number }, extra: any) => {
									return {
										content: [
											{
												type: "text" as const,
												text: String(args.a + args.b)
											}
										]
									}
								}
							}
						]
					}
				]
			}
		]);
	})

	afterAll(async () => {
		await RootService.Stop(root)
	})

	test("su creazione", async () => {
		let srs = root.nodeByPath('/http/http-stateful-mcp')
		expect(srs).toBeInstanceOf(HTTPStatefulMCPService)
	})


	test("chiamo un tool gia' esistente", async () => {

		let client: Client | undefined = undefined
		const baseUrl = new URL("http://localhost:5001/mcp");
		try {

			client = new Client({
				name: 'streamable-http-client',
				version: '1.0.0'
			});
			const transport = new StreamableHTTPClientTransport(
				baseUrl
			);
			await client.connect(transport);
			console.log("Connected using Streamable HTTP transport")

			// Lista i tool disponibili
			const resp = await client.listTools()
			console.log("Tools available:", resp)

			// Chiama il tool "sum" usando callTool
			const sumResult = await client.callTool({
				name: "sum",
				arguments: {
					a: 5,
					b: 3
				}
			});
			console.log("Sum result:", sumResult);

		} catch (error) {
			console.error("Failed to connect using Streamable HTTP transport:", error);
		}

	}, 100000)


	test("aggiungo un tool e lo chiamo", async () => {

		let client: Client | undefined = undefined
		const baseUrl = new URL("http://localhost:5001/mcp");
		try {

			client = new Client({
				name: 'streamable-http-client',
				version: '1.0.0'
			});
			const transport = new StreamableHTTPClientTransport(
				new URL(baseUrl)
			);
			await client.connect(transport);
			console.log("Connected using Streamable HTTP transport")

			// aggiungo un tool
			await new Bus(root, "/http/http-stateful-mcp").dispatch({
				type: HTTPMCPAction.ADD_TOOL,
				payload: {
					name: "subtract",
					config: {
						title: "Sottrazione",
						description: "Esegue la sottrazione di due numeri",
						inputSchema: {
							type: "object",
							properties: {
								a: { type: "number" },
								b: { type: "number" }
							},
							required: ["a", "b"]
						}
					},
					execute: async (args: { a: number, b: number }, extra: any) => {
						return {
							content: [
								{
									type: "text" as const,
									text: String(args.a - args.b)
								}
							]
						}
					}
				}
			})

			// liksta i tool disponibili
			const resp = await client.listTools()
			console.log("Tools available:", resp)

			// Chiama il tool "sum" usando callTool
			const sumResult = await client.callTool({
				name: "subtract",
				arguments: {
					a: 5,
					b: 3
				}
			});
			console.log("Sum result:", sumResult);

		} catch (error) {
			console.error("Failed to connect using Streamable HTTP transport:", error);
		}

	}, 100000)


})

