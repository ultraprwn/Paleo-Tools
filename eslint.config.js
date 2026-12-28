import js from "@eslint/js";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default [
  js.configs.recommended,
  {files:["src/**/*.{js,jsx}"],languageOptions:{globals:globals.browser,parserOptions:{ecmaFeatures:{jsx:true}}},
    plugins:{"react-hooks":hooks},
    rules:{"react-hooks/rules-of-hooks":"error","react-hooks/exhaustive-deps":"warn","no-unused-vars":["warn",{varsIgnorePattern:"^[A-Z]"}]}},
];
