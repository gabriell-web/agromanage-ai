import { defineRailway, project, service } from "railway/iac";
// O banco e suas credenciais são administrados separadamente.
export const partial = "agromanage";
export default defineRailway(() => {
  const agromanage = service("agromanage", {
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    deploy: {
      healthcheckPath: "/ready",
      healthcheckTimeout: 120,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 3,
    },
  });

  return project("agromanage-piloto", {
    variables: { managed: false },
    resources: [agromanage],
  });
});
