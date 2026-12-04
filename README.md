# IIT Madras Assignment Practice Mode

Practice on past assignments in the IIT Madras BS Degree portal. The extension hides the portal's released answers so you can work through each question before checking it. It is an independent student project.

## Install in desktop Chrome

1. On GitHub, choose **Code → Download ZIP**, then extract the ZIP. If you already have the files, keep `manifest.json` and `content.js` in the same folder.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Open a past assignment on `seek.onlinedegree.iitm.ac.in`. Refresh the tab if it was already open.

## Practice an assignment

- Choose one or more options, or type a numerical or text answer.
- Click **Check Answer**. Correct options turn green and incorrect selections turn red. For written answers, the extension displays the portal's expected answer beside the result.
- Click **Hide & Retry** to clear the current attempt, or move to another question to start fresh.

The extension runs only on the IIT Madras portal and uses the answers the portal has already released. Practice attempts stay in the browser tab. The extension makes no network requests and sends no answers or grades to the portal.

The interaction flows were tested on a sample assignment page based on the supplied portal markup. Written answers use exact text matching with whitespace normalization or exact numerical equivalence when both values are numbers. Portal markup changes or answer formats such as ranges may require an update.
