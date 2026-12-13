import {
  ActionRowBuilder,
  ButtonBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MessageFlags,
  SectionBuilder,
  StringSelectMenuBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
  type MessageMentionOptions,
} from 'discord.js';
import { LIMITS } from '../config/defaults.js';
import { BRAND, Colors } from './theme.js';

export interface CardPayload {
  flags: MessageFlags.IsComponentsV2;
  components: ContainerBuilder[];
  allowedMentions: MessageMentionOptions;
}

export interface EphemeralCardPayload extends Omit<CardPayload, 'flags'> {
  flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral];
}

export interface CardOptions {
  title: string;
  lines?: string[];
  color?: number;
  footer?: string;
  /** Small round image next to the footer text, e.g. the project avatar. */
  footerAvatar?: string;
  rows?: ActionRowBuilder<ButtonBuilder>[];
  /** User ids that may actually ping (everything else stays silent). */
  mentions?: string[];
  selectRows?: ActionRowBuilder<StringSelectMenuBuilder>[];
  extra?: (TextDisplayBuilder | SeparatorBuilder | MediaGalleryBuilder | SectionBuilder)[];
}

function fitBody(title: string, lines: string[], footer: string): string {
  const budget = LIMITS.textBudgetPerMessage - title.length - footer.length - 16;
  let body = lines.join('\n');
  if (body.length <= budget) return body;
  const marker = '\n…';
  body = body.slice(0, Math.max(0, budget - marker.length)) + marker;
  return body;
}

/** Build the standard Components V2 card used across the whole bot. */
export function card(o: CardOptions): CardPayload {
  const footerText = `-# ${o.footer ?? BRAND}`;
  const container = new ContainerBuilder().setAccentColor(o.color ?? Colors.neutral);

  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`# ${o.title}`));

  if (o.lines?.length) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small),
    );
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(fitBody(`# ${o.title}`, o.lines, footerText)),
    );
  }

  for (const extra of o.extra ?? []) {
    if (extra instanceof SeparatorBuilder) container.addSeparatorComponents(extra);
    else if (extra instanceof MediaGalleryBuilder) container.addMediaGalleryComponents(extra);
    else if (extra instanceof SectionBuilder) container.addSectionComponents(extra);
    else container.addTextDisplayComponents(extra);
  }

  for (const row of o.rows ?? []) container.addActionRowComponents(row);
  for (const row of o.selectRows ?? []) container.addActionRowComponents(row);

  if (o.footerAvatar) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(footerText))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(o.footerAvatar)),
    );
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(footerText));
  }

  return {
    flags: MessageFlags.IsComponentsV2,
    components: [container],
    allowedMentions: { parse: [], ...(o.mentions?.length ? { users: o.mentions } : {}) },
  };
}

export function ephemeralCard(o: CardOptions): EphemeralCardPayload {
  const base = card(o);
  return { ...base, flags: [MessageFlags.IsComponentsV2, MessageFlags.Ephemeral] };
}

/** Progress bar like ▰▰▰▱▱▱. Clamps to [0, max]; returns empty-safe output for max<=0. */
export function progressBar(current: number, max: number, size = 12): string {
  if (max <= 0 || size <= 0) return '▱'.repeat(Math.max(0, size));
  const ratio = Math.min(1, Math.max(0, current / max));
  const filled = Math.round(ratio * size);
  return '▰'.repeat(filled) + '▱'.repeat(size - filled);
}

/**
 * Label/value pair. Short values go on their own `###` heading so the emoji inside them
 * renders noticeably larger; long or multi-line values stay inline.
 */
export function kv(label: string, value: string): string {
  if (!value.includes('\n') && value.length <= 48) return `**${label}**\n### ${value}`;
  return `**${label}:** ${value}`;
}

export function separator(): SeparatorBuilder {
  return new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
}

export function text(content: string): TextDisplayBuilder {
  return new TextDisplayBuilder().setContent(content);
}
