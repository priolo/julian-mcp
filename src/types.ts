import { JsonSchema } from "json-schema-to-zod";



export enum HTTPMCPAction  {
	ADD_TOOL = "add-tool",
}

export interface IHTTPMPCActions {
	[HTTPMCPAction.ADD_TOOL]: (tool: ToolSchema) => Promise<void>
}

export interface ToolSchema {
	name: string
	config?: {
		title?: string
		description?: string
		inputSchema?: JsonSchema
		outputSchema?: JsonSchema
		annotations?: any
	};
	execute: (args: any, extra?: any) => Promise<any>;
}
