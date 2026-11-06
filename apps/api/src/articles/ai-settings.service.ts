import { BadRequestException, Injectable } from "@nestjs/common";
import type { AiProviderConfig } from "@arena/types";
import { PrismaService } from "../prisma/prisma.service";

const PROVIDERS = new Set(["anthropic", "openai"]);
const mask = (key: string) => (key.length <= 8 ? "••••" : `${key.slice(0, 7)}...${key.slice(-4)}`);

@Injectable()
export class AiSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<AiProviderConfig> {
    const row = await this.prisma.aiProviderSetting.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } });
    return {
      provider: row.provider as AiProviderConfig["provider"],
      apiKey: row.apiKey ? mask(row.apiKey) : "",
      model: row.model,
      hasKey: !!row.apiKey,
    };
  }

  /** Internal use only (article generator) — returns the real key, never sent to the client. */
  async getRaw() {
    return this.prisma.aiProviderSetting.upsert({ where: { id: "default" }, update: {}, create: { id: "default" } });
  }

  async update(body: { provider?: string; apiKey?: string; model?: string | null }) {
    const data: { provider?: string; apiKey?: string; model?: string | null } = {};
    if (body.provider !== undefined) {
      if (!PROVIDERS.has(body.provider)) throw new BadRequestException(`"provider" must be one of: ${[...PROVIDERS].join(", ")}`);
      data.provider = body.provider;
    }
    // Only overwrite the stored key when a new, non-masked value is actually submitted.
    if (typeof body.apiKey === "string" && body.apiKey.trim() && !body.apiKey.includes("...")) {
      data.apiKey = body.apiKey.trim();
    }
    if (body.model !== undefined) data.model = body.model?.trim() || null;

    await this.prisma.aiProviderSetting.upsert({
      where: { id: "default" },
      update: data,
      create: { id: "default", ...data },
    });
    return this.get();
  }
}
