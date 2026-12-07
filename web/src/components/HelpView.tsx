import React from 'react';
import {
  ArrowLeft,
  Car,
  Dices,
  Download,
  Mic,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';

interface HelpViewProps {
  onBack: () => void;
}

export const HelpView: React.FC<HelpViewProps> = ({ onBack }) => {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-amber-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Welcome
        </button>
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          How to Play Road Trip DM
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Everything you need to run a hands-free D&amp;D 5.5e (2024) session while driving.
        </p>
      </div>

      {/* 1. 3-Step Quick Start */}
      <section className="glass-card rounded-3xl p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-amber-300">
          <Sparkles className="h-5 w-5" />
          1. Quick Start in 3 Steps
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            [
              'Step 1: Prepare Heroes',
              'Open Manage Characters to inspect the 5 pre-made level-3 heroes, build custom 5.5e characters, or import public sheets from D&DBeyond.com.',
            ],
            [
              'Step 2: Create or Resume',
              'From the Welcome screen, pick Create New Adventure (choose a one-shot or custom premise + add your pre-created heroes) or Continue Saved Adventure.',
            ],
            [
              'Step 3: Drive Hands-Free',
              'Once Drive Mode starts, the DM speaks the opening scene and automatically listens for your reply—no screen tapping required.',
            ],
          ].map(([title, desc]) => (
            <div key={title} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="font-bold text-white">{title}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Hands-Free Voice Commands */}
      <section className="glass-card rounded-3xl p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-emerald-300">
          <Mic className="h-5 w-5" />
          2. Hands-Free Voice Commands &amp; Car Chatter
        </h2>
        <p className="mt-2 text-sm text-slate-300">
          In <strong className="text-white">Conversational Mode</strong> (default), the mic opens automatically right after the DM finishes speaking. In <strong className="text-white">Strict Wake-Word Mode</strong>, side chatter in the car is ignored unless a sentence includes your wake phrase.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            ['“Pause DM” or “Hold on”', 'Pauses gameplay listening so passengers can talk freely without triggering the DM.'],
            ['“Hey DM” or “Resume DM”', 'Wakes the DM back up from Pause or triggers a command in Wake-Word mode.'],
            ['“End turn” or “That’s my turn”', 'Finishes your combat turn when you want to skip remaining Bonus Actions or Movement.'],
            ['“Recap” / “Repeat”', 'Speaks a “Previously on…” summary or repeats the DM’s last spoken line.'],
          ].map(([cmd, meaning]) => (
            <div key={cmd} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="font-mono text-sm font-bold text-amber-300">{cmd}</div>
              <p className="mt-1 text-xs text-slate-400">{meaning}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. D&D 5.5e Turn Economy & Dice */}
      <section className="glass-card rounded-3xl p-6">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold text-sky-300">
          <Swords className="h-5 w-5" />
          3. How the 5.5e DM Runs Combat &amp; Rolls
        </h2>
        <ul className="mt-3 space-y-2.5 text-sm text-slate-300">
          <li className="flex items-start gap-2.5">
            <Dices className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong className="text-white">App-Managed Rolls by Default:</strong> All Initiative, Attack, Skill, Damage, and Saving Throw rolls are rolled automatically by the server. (Passengers can optionally enable <em>Manual Roll Override</em> in Settings.)
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              <strong className="text-white">Unused Bonus Actions &amp; Movement:</strong> After you take an Action, the DM checks your sheet and reminds you if you still have Movement or Bonus Actions (like <em>Second Wind</em>, <em>Cunning Action</em>, <em>Healing Word</em>, or drinking a <em>Potion of Healing</em>—which is a Bonus Action in 2024 rules).
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>
              <strong className="text-white">Reactions &amp; 2024 Rules:</strong> When an enemy threatens a hit against a caster with <em>Shield</em> or leaves melee reach, the DM pauses and asks if you want to spend your Reaction. 2024 Surprise grants Disadvantage on Initiative, Weapon Masteries (<em>Vex</em>, <em>Sap</em>, <em>Slow</em>, <em>Graze</em>, <em>Nick</em>, etc.) trigger automatically, and Bloodied appears at ≤50% HP.
            </span>
          </li>
        </ul>
      </section>

      {/* 4. D&D Beyond & Android Auto */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="glass-card rounded-3xl p-6">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Download className="h-4 w-4 text-amber-300" />
            Importing from D&amp;DBeyond.com
          </h2>
          <ol className="mt-3 list-inside list-decimal space-y-1.5 text-xs leading-relaxed text-slate-300">
            <li>Open your character sheet on <span className="text-white">dndbeyond.com</span>.</li>
            <li>Go to <strong>Character Settings → Character Privacy</strong> and set it to <strong>Public</strong>.</li>
            <li>Copy the character link and paste it into <strong>Manage Characters → Import D&amp;D Beyond</strong>.</li>
          </ol>
        </section>

        <section className="glass-card rounded-3xl p-6">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
            <Car className="h-4 w-4 text-emerald-400" />
            Android Auto One-Time Setup
          </h2>
          <ol className="mt-3 list-inside list-decimal space-y-1.5 text-xs leading-relaxed text-slate-300">
            <li>On your phone, open <strong>Settings → Android Auto</strong>.</li>
            <li>Scroll to the bottom and tap <strong>Version</strong> 10 times to unlock Developer Mode.</li>
            <li>Tap <strong>⋮ → Developer settings</strong> and enable <strong>Unknown sources</strong>.</li>
          </ol>
        </section>
      </div>
    </div>
  );
};
