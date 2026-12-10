// Where tests find the app's local database: vhs() sets it while testing.
// Its own file, so vhs() can name it without loading the database code.
const TEST_DATABASE_URL_KEY = "VHS_DATABASE_URL";

export { TEST_DATABASE_URL_KEY };
