/* ==========================================================
   INTERACTIVE JAVASCRIPT FOR STUDENT PORTFOLIO
   ========================================================== */

// Wait until the entire HTML document is loaded before running code
document.addEventListener("DOMContentLoaded", () => {
  
  /* ----------------------------------------------------------
     1. "Say Hello" Interactive Button
     Demonstrates: selecting an element, listening for clicks, 
     and updating HTML content dynamically.
     ---------------------------------------------------------- */
  const sayHelloBtn = document.getElementById("say-hello-btn");
  const greetingBox = document.getElementById("greeting-box");

  // Array of friendly greetings to rotate through
  const greetings = [
    "✨ Welcome to my website! Thanks for stopping by.",
    "🚀 Excited to learn web development every single day!",
    "☕ Hope you're having a wonderful and productive day!",
    "💡 Coding is like solving puzzles — and I love puzzles!"
  ];

  let currentGreetingIndex = 0;

  sayHelloBtn.addEventListener("click", () => {
    // Show the box by removing the "hidden" CSS class
    greetingBox.classList.remove("hidden");

    // Set the text content to the current greeting
    greetingBox.textContent = greetings[currentGreetingIndex];

    // Move to the next greeting for the next click
    currentGreetingIndex = (currentGreetingIndex + 1) % greetings.length;

    // Small console log to help beginners see how the browser console works
    console.log("Greeting updated! Current index:", currentGreetingIndex);
  });

  /* ----------------------------------------------------------
     2. Interactive Contact Form
     Demonstrates: form submission prevention, reading user input,
     and showing dynamic feedback.
     ---------------------------------------------------------- */
  const contactForm = document.getElementById("contact-form");
  const formFeedback = document.getElementById("form-feedback");

  contactForm.addEventListener("submit", (event) => {
    // Prevent the default browser behavior (which reloads the whole page)
    event.preventDefault();

    // Read the values entered by the user
    const nameInput = document.getElementById("name").value.trim();
    const emailInput = document.getElementById("email").value.trim();

    // Display a friendly confirmation message
    formFeedback.textContent = `Thank you, ${nameInput}! Your message has been received. I'll reach out to ${emailInput} soon.`;
    formFeedback.classList.remove("hidden");
    formFeedback.classList.add("success");

    // Clear the form fields for a clean user experience
    contactForm.reset();

    // Log the successful submission in the developer console
    console.log("Form successfully submitted by:", nameInput);
  });

});
