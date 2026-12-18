module.exports = function () {
  const pathPrefix = process.env.ELEVENTY_PATH_PREFIX || "/";
  const siteUrl = (process.env.SITE_URL || "https://captain-hawk.github.io/trainee-customs-learning").replace(/\/$/, "");
  return {
    name: "Aditee's Learning Corner",
    tagline: "Customs curriculum for trainee customs officers",
    pathPrefix,
    siteUrl,
    pdfPath: "/print/aditees-learning-corner.pdf"
  };
};
