// Cognito configuration for Amplify. CRA inlines REACT_APP_* variables at build
// time, so a build is pointed at a different (staging) user pool by setting the
// variables below when `npm run build` runs. With none of them set, every build
// gets the production resources below, exactly as this module always has.
//
// The pure `buildCognitoConfig(env)` form exists so the override rules can be
// exercised without touching the real environment; the default export is just
// that function applied to process.env.

const PRODUCTION_IDENTITY_POOL_ID = 'us-east-1:fbb09891-723a-48db-80ac-facd1ca9ec4b';
const PRODUCTION_USER_POOL_ID = 'us-east-1_EvBbozIjd';
const PRODUCTION_USER_POOL_CLIENT_ID = 'kpd58387a2f9e4fe1d42sfd1q';

export const buildCognitoConfig = (env) => {
  const userPoolId = env.REACT_APP_COGNITO_USER_POOL_ID;
  const userPoolClientId = env.REACT_APP_COGNITO_USER_POOL_CLIENT_ID;
  const identityPoolId = env.REACT_APP_COGNITO_IDENTITY_POOL_ID;

  // Fail closed rather than half-configuring auth: overriding the user pool
  // means overriding its app client too (and vice versa).
  if (!userPoolId !== !userPoolClientId) {
    throw new Error('REACT_APP_COGNITO_USER_POOL_ID and REACT_APP_COGNITO_USER_POOL_CLIENT_ID ' +
      'must be set together: set both to override the production user pool, or neither.');
  }

  // An identity pool override only makes sense alongside a user pool override;
  // on its own it would authenticate against one pool while fetching AWS
  // credentials from another.
  if (identityPoolId && !userPoolId) {
    throw new Error('REACT_APP_COGNITO_IDENTITY_POOL_ID is set without ' +
      'REACT_APP_COGNITO_USER_POOL_ID and REACT_APP_COGNITO_USER_POOL_CLIENT_ID. Set the pair ' +
      'as well, or unset the identity pool.');
  }

  if (!userPoolId) {
    // No overrides: the production Cognito resources.
    return {
      Auth: {
        Cognito: {
          // REQUIRED - Amazon Cognito Identity Pool ID
          identityPoolId: PRODUCTION_IDENTITY_POOL_ID,
          userPoolId: PRODUCTION_USER_POOL_ID,
          userPoolClientId: PRODUCTION_USER_POOL_CLIENT_ID,
        },
      },
    };
  }

  return {
    Auth: {
      Cognito: {
        // Deliberately no identityPoolId unless one is given: the staging
        // environment has no identity pool of its own (unauthenticated AWS
        // credentials are never used), and Amplify v6 — verified on
        // aws-amplify@6.20.0 — simply skips the identity-pool branch when the
        // config omits one.
        ...(identityPoolId ? { identityPoolId } : {}),
        userPoolId,
        userPoolClientId,
      },
    },
  };
};

export default buildCognitoConfig(process.env);
