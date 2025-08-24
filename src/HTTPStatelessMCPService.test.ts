
import { RootService } from "@priolo/julian";
import fetch from 'node-fetch';
import { HTTPStatelessMCPService } from "./HTTPStatelessMCPService.js";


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
						class: HTTPStatelessMCPService,
					}
				]
			}
		]);
	})

	afterAll(async () => {
		await RootService.Stop(root)
	})

	test("su creazione", async () => {
		let srs = root.nodeByPath('/http/http-stateless-mcp')
		expect(srs).toBeInstanceOf(HTTPStatelessMCPService)
	})


	test("su richiesta", async () => {

		const payload = {
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name: "sum", arguments: { a: 3, b: 5 } },
		};

		const res = await fetch('http://localhost:5001/mcp', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Accept': 'application/json, text/event-stream'
			},
			body: JSON.stringify(payload),
		});

		if (!res.ok) throw new Error(await res.text());
		const result = await res.json() as string;

		expect(result).toBe("8");
		return result;
	}, 100000)

	test("inizializzazione, richiesta lista capabilities, esecuzione tool e chiusura ", async () => {
		console.log("🔄 Inizializzazione client MCP...");
		await sendMcpRequest("initialize", {
			protocolVersion: "2024-11-05",
			capabilities: {},
			clientInfo: { name: "demo-client", version: "1.0.0" },
		});

		console.log("🔍 Lista tools disponibili:");
		const tools = (await sendMcpRequest("tools/list")) as Array<{ name: string }>;
		console.table(tools);

		if (tools.find((t) => t.name === "read_file")) {
			console.log("📂 Lettura file di esempio con tool 'read_file'...");
			const content = await sendMcpRequest("tools/call", {
				name: "read_file",
				arguments: { path: "package.json" },
			});
			console.log("✅ Contenuto:", content);
		}

		console.log("📦 Lista risorse:");
		const resources = (await sendMcpRequest("resources/list")) as Array<{ uri: string }>;
		console.table(resources);

		if (resources.length) {
			console.log("📖 Letti prima risorsa...");
			const res = await sendMcpRequest("resources/read", { uri: resources[0].uri });
			console.log(res);
		}
	})
})


// --- TYPES DI BASE (MCP semplificato) ---
interface McpRequest {
	jsonrpc: "2.0";
	id: string | number;
	method: string;
	params?: unknown;
}

interface McpResponse {
	jsonrpc: "2.0";
	id: string | number;
	result?: unknown;
	error?: { code: number; message: string; data?: unknown };
}


// --- FUNZIONI UTILI ---
async function sendMcpRequest(method: string, params?: unknown): Promise<unknown> {
	const body: McpRequest = {
		jsonrpc: "2.0",
		id: crypto.randomUUID(),
		method,
		params,
	};

	const res = await fetch("http://localhost:5001/mcp", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});

	if (!res.ok) {
		throw new Error(`HTTP ${res.status} – ${await res.text()}`);
	}

	const data = (await res.json()) as McpResponse;
	if (data.error) {
		throw new Error(`MCP Error ${data.error.code}: ${data.error.message}`);
	}
	return data.result;
}
