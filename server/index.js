// Local dev server; on Vercel, api/index.js imports the app instead
import app from './app.js';

const PORT = process.env.PORT || 5001;

app.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start server on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`Server is successfully running on http://localhost:${PORT}`);
});
