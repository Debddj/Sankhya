import { artificialIntelligenceQuestions } from "./artificial-intelligence";
import { calculusQuestions } from "./calculus";
import { databaseQuestions } from "./databases";
import { generalAptitudeQuestions } from "./general-aptitude";
import { linearAlgebraQuestions } from "./linear-algebra";
import { machineLearningQuestions } from "./machine-learning";
import { probabilityQuestions } from "./probability";
import { programmingQuestions } from "./programming";

export const QUESTION_BANK = [
  ...probabilityQuestions, ...linearAlgebraQuestions, ...calculusQuestions,
  ...programmingQuestions, ...databaseQuestions, ...machineLearningQuestions,
  ...artificialIntelligenceQuestions, ...generalAptitudeQuestions,
];
export const DIAGNOSTIC_QUESTIONS = [
  probabilityQuestions[0]!, probabilityQuestions[2]!, linearAlgebraQuestions[0]!,
  linearAlgebraQuestions[4]!, calculusQuestions[0]!, calculusQuestions[3]!,
  programmingQuestions[1]!, programmingQuestions[6]!, databaseQuestions[0]!,
  databaseQuestions[3]!, machineLearningQuestions[1]!, machineLearningQuestions[4]!,
  artificialIntelligenceQuestions[3]!, generalAptitudeQuestions[0]!,
];
export { artificialIntelligenceQuestions, calculusQuestions, databaseQuestions, generalAptitudeQuestions,
  linearAlgebraQuestions, machineLearningQuestions, probabilityQuestions, programmingQuestions };
