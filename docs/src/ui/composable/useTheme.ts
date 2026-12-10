import { onMounted, ref, type Ref } from "vue";

// Light or dark, as index.html's first script set it before the page painted.
type Theme = {
  dark: Ref<boolean>;
  toggleTheme: () => void;
};

// The site's theme: the visitor's last choice, or else their system's.
function useTheme(): Theme {
  const dark = ref(false); // the build has no screen, so it renders light
  onMounted((): void => {
    dark.value = document.documentElement.classList.contains("dark");
  });

  function toggleTheme(): void {
    dark.value = !dark.value;
    document.documentElement.classList.toggle("dark", dark.value);
    let choice = "light";
    if (dark.value) {
      choice = "dark";
    }
    localStorage.setItem("theme", choice);
  }

  return { dark, toggleTheme };
}

export { useTheme, type Theme };
