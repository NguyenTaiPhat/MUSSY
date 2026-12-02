import { motion } from "framer-motion";
import { EfficiencyGauge } from "@/components/playground/EfficiencyGauge";
import { HotkeysLab } from "@/components/playground/HotkeysLab";
import { MiniLyricsLab } from "@/components/playground/MiniLyricsLab";
import { WidgetPreviewLab } from "@/components/playground/WidgetPreviewLab";
import { useLanguage } from "@/hooks/useLanguage";

export function FeaturePlayground() {
  const { t } = useLanguage();

  return (
    <section
      id="experience"
      className="border-t border-[var(--border-hairline)] px-5 py-24 sm:px-6 sm:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0.92, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl"
        >
          <h2 className="text-balance text-3xl font-extrabold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[2.75rem] sm:leading-[1.1]">
            {t.playground.headingLead}{" "}
            <span className="font-editorial font-normal text-[var(--accent)]">
              {t.playground.headingAccent}
            </span>
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed text-[var(--text-secondary)]">
            {t.playground.subtitle}
          </p>
        </motion.div>

        {/* Asymmetric 12-column Studio Workbench */}
        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <WidgetPreviewLab />
          </div>
          <div className="lg:col-span-5">
            <MiniLyricsLab />
          </div>
          <div className="lg:col-span-5">
            <HotkeysLab />
          </div>
          <div className="lg:col-span-7">
            <EfficiencyGauge />
          </div>
        </div>
      </div>
    </section>
  );
}
