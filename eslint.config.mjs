import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'scripts/**/*', 'backend_flask/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
