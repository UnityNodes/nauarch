import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

export interface GnomcpOptions {
  readonly bin: string;
  readonly config: string;
  readonly keysPath: string;
  readonly auditPath: string;
  readonly profile: string;
  readonly key: string;
}

interface ToolResult {
  readonly isError?: boolean;
  readonly content?: readonly { readonly type: string; readonly text?: string }[];
  readonly structuredContent?: Record<string, unknown>;
}

const CALL_TIMEOUT_MS = 60_000;

function textOf(r: ToolResult): string {
  return (r.content ?? []).map((c) => c.text ?? "").join("\n");
}

export class Gnomcp {
  readonly #client: Client;
  readonly #o: GnomcpOptions;

  private constructor(client: Client, o: GnomcpOptions) {
    this.#client = client;
    this.#o = o;
  }

  static async open(o: GnomcpOptions): Promise<Gnomcp> {
    const transport = new StdioClientTransport({
      command: o.bin,
      args: ["-config", o.config, "-audit-path", o.auditPath],
      env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", GNOMCP_AGENT_KEYS_PATH: o.keysPath },
      stderr: "ignore",
    });
    const client = new Client({ name: "nauarch-agent", version: "1.0.0" });
    await client.connect(transport);
    return new Gnomcp(client, o);
  }

  async #tool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const r = (await this.#client.callTool({ name, arguments: args }, undefined, { timeout: CALL_TIMEOUT_MS })) as ToolResult;
    if (r.isError) throw new Error(`gnomcp ${name}: ${textOf(r).slice(0, 300)}`);
    return r;
  }

  async address(): Promise<string> {
    const r = await this.#tool("gno_key_address", { profile: this.#o.profile, key: this.#o.key });
    const found = /g1[02-9ac-hj-np-z]{38}/.exec(textOf(r) + JSON.stringify(r.structuredContent ?? {}));
    if (!found) throw new Error("gnomcp did not report the agent address");
    return found[0];
  }

  async height(): Promise<number> {
    const r = await this.#tool("gno_status", { profile: this.#o.profile });
    const h = Number((r.structuredContent?.height as number | undefined) ?? /height[^0-9]*(\d+)/i.exec(textOf(r))?.[1]);
    if (!Number.isFinite(h)) throw new Error("gnomcp did not report a height");
    return h;
  }

  async call(realm: string, fn: string, args: readonly string[]): Promise<string> {
    const r = await this.#tool("gno_call", { profile: this.#o.profile, key: this.#o.key, realm, func: fn, args: [...args] });
    const hash = r.structuredContent?.tx_hash;
    if (typeof hash !== "string" || !hash) throw new Error("gnomcp call returned no transaction hash");
    return hash;
  }

  async close(): Promise<void> {
    await this.#client.close();
  }
}

export interface Reader {
  eval(expression: string): Promise<string>;
  height(): Promise<number>;
}

export class GnomcpSeat {
  readonly address: string;
  readonly #reader: Reader;
  readonly #gnomcp: Gnomcp;
  readonly #realm: string;

  constructor(address: string, reader: Reader, gnomcp: Gnomcp, realm: string) {
    this.address = address;
    this.#reader = reader;
    this.#gnomcp = gnomcp;
    this.#realm = realm;
  }

  eval(expression: string): Promise<string> {
    return this.#reader.eval(expression);
  }

  height(): Promise<number> {
    return this.#reader.height();
  }

  call(method: string, args: readonly string[]): Promise<string> {
    return this.#gnomcp.call(this.#realm, method, args);
  }
}
