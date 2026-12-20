import { moduleSeed as m, topic as t, type SectionSeed } from "./types";

export const calculusAndOptimization: SectionSeed = {
  id: "calculus-optimization", number: 3, title: "Calculus and Optimization",
  shortTitle: "Calculus & Optimization", accent: "math",
  modules: [
    m("single-variable-functions-module", "Functions of a single variable",
      "Functions of a single variable", 100, "FOUNDATION", ["Domain restrictions must be checked before applying a derivative or inverse operation."],
      [t("single-variable-functions", "Functions of a single variable")]),
    m("limits-continuity", "Limit, continuity and differentiability",
      "Limit, continuity and differentiability", 150, "HIGH", ["Differentiability implies continuity, but continuity does not imply differentiability.", "One-sided limits matter at interval endpoints."],
      [t("limits", "Limit", ["single-variable-functions"]),
        t("continuity", "Continuity", ["limits"]),
        t("differentiability", "Differentiability", ["continuity"])]),
    m("taylor-series-module", "Taylor series",
      "Taylor series", 140, "HIGH", ["A Taylor polynomial is local to its expansion point; convergence and remainder conditions are part of the theorem."],
      [t("taylor-series", "Taylor series", ["differentiability"])]),
    m("maxima-minima-module", "Maxima and minima",
      "Maxima and minima", 130, "HIGH", ["A stationary point can be a local maximum, local minimum, or saddle/inflection point; check the higher-order or sign conditions."],
      [t("maxima-minima", "Maxima and minima", ["differentiability"])]),
    m("single-variable-optimization", "Optimization involving a single variable",
      "Optimization involving a single variable", 150, "HIGH", ["Endpoint candidates and points of non-differentiability must be included in a constrained one-variable search."],
      [t("optimization-single-variable", "Optimization involving a single variable", ["maxima-minima", "taylor-series"])]),
  ],
};
