class GitHubUserNotFoundError extends Error {
  constructor(username) {
    super(`GitHub user not found: ${username}`);
    this.name = "GitHubUserNotFoundError";
    this.username = username;
  }
}

class GitHubReporter {
  constructor(username) {
    this.username = username;
  }

  async getReport() {
    const headers = {
      "User-Agent": "github-profile-reporter-node22",
      Accept: "application/vnd.github+json",
    };

    const profileUrl = `https://api.github.com/users/${encodeURIComponent(this.username)}`;
    const reposUrl = `https://api.github.com/users/${encodeURIComponent(this.username)}/repos?per_page=10&sort=updated`;

    let profileResponse;
    let reposResponse;

    try {
      [profileResponse, reposResponse] = await Promise.all([
        fetch(profileUrl, { headers }),
        fetch(reposUrl, { headers }),
      ]);
    } catch {
      throw new Error("Could not reach GitHub. Check your connection.");
    }

    if (
      this.#isRateLimitResponse(profileResponse) ||
      this.#isRateLimitResponse(reposResponse)
    ) {
      throw new Error("GitHub rate limit reached. Try again later.");
    }

    if (profileResponse.status === 404) {
      throw new GitHubUserNotFoundError(this.username);
    }

    if (!profileResponse.ok) {
      throw new Error(
        `Failed to fetch profile for ${this.username} (HTTP ${profileResponse.status}).`
      );
    }

    if (!reposResponse.ok) {
      throw new Error(
        `Failed to fetch repositories for ${this.username} (HTTP ${reposResponse.status}).`
      );
    }

    const [profileData, reposData] = await Promise.all([
      profileResponse.json(),
      reposResponse.json(),
    ]);

    const repositories = reposData.map((repo) => ({
      name: repo.name,
      language: repo.language || "No language listed",
      stars: typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
    }));

    const totalStars = repositories.reduce((sum, repo) => sum + repo.stars, 0);

    let mostStarredRepo = null;
    repositories.forEach((repo) => {
      if (!mostStarredRepo || repo.stars > mostStarredRepo.stars) {
        mostStarredRepo = repo;
      }
    });

    return {
      username: profileData.login || this.username,
      name: profileData.name || profileData.login || this.username,
      bio: profileData.bio || "No bio provided",
      followers:
        typeof profileData.followers === "number" ? profileData.followers : 0,
      publicRepos:
        typeof profileData.public_repos === "number"
          ? profileData.public_repos
          : 0,
      repositoriesShown: repositories.length,
      repositories,
      totalStars,
      mostStarredRepository: mostStarredRepo ? mostStarredRepo.name : "None",
    };
  }

  formatReport(report) {
    const lines = [
      "============================================",
      "         GITHUB PROFILE REPORTER",
      "============================================",
      "",
      `Username: ${report.username}`,
      `Name: ${report.name}`,
      `Bio: ${report.bio}`,
      `Followers: ${report.followers}`,
      `Public repositories on GitHub: ${report.publicRepos}`,
      `Repositories shown: ${report.repositoriesShown}`,
      "",
      "RECENTLY UPDATED REPOSITORIES",
      "--------------------------------------------",
    ];

    if (report.repositories.length === 0) {
      lines.push("No public repositories returned.");
    } else {
      report.repositories.forEach((repo, index) => {
        const starLabel = repo.stars === 1 ? "star" : "stars";
        lines.push(
          `${index + 1}. ${repo.name} | ${repo.language} | ${repo.stars} ${starLabel}`
        );
      });
    }

    lines.push(
      "--------------------------------------------",
      "",
      `Total stars in shown repositories: ${report.totalStars}`,
      `Most starred shown repository: ${report.mostStarredRepository}`
    );

    return lines.join("\n");
  }

  #isRateLimitResponse(response) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    return (
      response.status === 403 ||
      response.status === 429 ||
      remaining === "0"
    );
  }
}

async function runReports(usernames) {
  const reporters = usernames.map((username) => new GitHubReporter(username));

  for (const reporter of reporters) {
    try {
      const report = await reporter.getReport();
      const formatted = reporter.formatReport(report);
      console.log(formatted);
    } catch (error) {
      if (error instanceof GitHubUserNotFoundError) {
        console.log(error.message);
      } else if (error instanceof Error) {
        console.log(error.message);
      } else {
        console.log("Could not reach GitHub. Check your connection.");
      }
    } finally {
      console.log("Report attempt finished.");
      console.log("");
    }
  }
}

const developerUsernames = ["octocat", "torvalds"];
runReports(developerUsernames);