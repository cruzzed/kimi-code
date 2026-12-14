import { type FlagDefinitionInput, registerFlagDefinition } from '#/app/flag/flagRegistry';

export const SESSION_DECISION_MINIMAP_FLAG_ID = 'session_decision_minimap';
export const SESSION_DECISION_MINIMAP_FLAG_ENV = 'KIMI_CODE_EXPERIMENTAL_SESSION_DECISION_MINIMAP';

export const sessionDecisionMinimapFlag: FlagDefinitionInput = {
  id: SESSION_DECISION_MINIMAP_FLAG_ID,
  title: 'Session decision minimap',
  description: 'Show the latest session decision graph in the session info sidebar.',
  env: SESSION_DECISION_MINIMAP_FLAG_ENV,
  stages: {
    desktop: 'experimental',
    web: 'experimental',
  },
  effectTiming: 'immediate',
};

registerFlagDefinition(sessionDecisionMinimapFlag);
